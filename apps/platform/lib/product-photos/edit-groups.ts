import { z } from "zod";
import { baghdadMonthKey } from "@/lib/customer-format";
import { photoEditRow, type PhotoBackground, type PhotoEditAction, type PhotoEditOffer, type PhotoEditRow } from "./edits";
import type { ShelfProduct } from "./shelf";

/**
 * The tries of product_photo_edits the way the phone shows them: together per
 * photo of the merchant, since one photo may have several tries to choose
 * from. Photos of a set are decided together instead (photo-sets.ts). Pure rules; the reading is in hooks/use-photo-edits.
 */

export const photoTry = photoEditRow.extend({
    finished_at: z.string().nullable(),
    /** When it was first put on its product. The tries of its photo are counted anew from there. */
    kept_at: z.string().nullable(),
    /** What it was worth when it was first used, whether the wallet paid, a pack, or nobody. */
    price_iqd: z.number(),
    /** A second photo of the merchant's it was made with. */
    side_url: z.string().nullable(),
});
export type PhotoTry = z.infer<typeof photoTry>;
/** A try that came back with a photo. */
export type ReadyTry = PhotoTry & { result_url: string };

/** A try that has not come back after this long is shown as failed. */
export const GIVE_UP_MS = 4 * 60_000;

/** One photo of the merchant with a new one on its way, or waiting for a yes or a no. */
export interface PhotoGroup {
    key: string;
    /** Its latest try, whatever became of it. */
    newest: string;
    productId: string;
    /** The merchant's own photo, never changed. */
    original: string;
    /** The photo on the product now, whose place the new one takes: the merchant's own, or an earlier professional one. */
    replaces: string;
    state: "ready" | "working" | "failed";
    /** The tries to choose from, oldest first. */
    ready: readonly ReadyTry[];
    /** A try is on its way, maybe beside ready ones. */
    working: boolean;
    /** Why the newest try brought no photo. Null when it did, or still may. */
    failure: NonNullable<PhotoEditRow["failure"]> | null;
    /** The background asked for last. */
    background: PhotoBackground;
    triesLeft: number;
    /** Its place in line: when there was first something to decide, or when the running try began. */
    since: number;
}

const at = (moment: string): number => Date.parse(moment);
const isReady = (row: PhotoTry): row is ReadyTry => row.status === "ready" && row.result_url !== null;
const isRunning = (row: PhotoTry, now: number): boolean => row.status === "working" && now - at(row.created_at) < GIVE_UP_MS;
const cameBackAt = (row: PhotoTry): number => (row.finished_at ? at(row.finished_at) : at(row.created_at) + GIVE_UP_MS);

/** Tries of one photo of one product belong together, whatever they were made to replace. */
export const photoKey = (row: Pick<PhotoTry, "product_id" | "source_url">): string => `${row.product_id} ${row.source_url}`;

/** The first moment of the Baghdad month `now` is in: tries and free photos are counted per month. */
export function monthStart(now: number): Date {
    return new Date(`${baghdadMonthKey(new Date(now))}-01T00:00:00+03:00`);
}

/** When the next running try is given up; null when nothing is running. */
export function nextGiveUp(tries: readonly PhotoTry[], now: number): number | null {
    const ends = tries.filter((row) => isRunning(row, now)).map((row) => at(row.created_at) + GIVE_UP_MS);
    return ends.length > 0 ? Math.min(...ends) : null;
}

/** The clean photos made alone that are being made or wait for a choice; those decided are left out. The first to come back is first. */
export function groupTries(tries: readonly PhotoTry[], now: number, triesEach: number): PhotoGroup[] {
    const byPhoto = new Map<string, PhotoTry[]>();
    for (const row of [...tries].sort((a, b) => at(a.created_at) - at(b.created_at))) {
        // A clean photo of a set is counted among the tries, and used in its set.
        if (row.look !== "clean" || (row.set_id !== null && row.status !== "kept" && row.status !== "restored")) continue;
        const key = photoKey(row);
        const rows = byPhoto.get(key);
        if (rows) rows.push(row);
        else byPhoto.set(key, [row]);
    }
    const countFrom = monthStart(now).getTime();
    return [...byPhoto.entries()]
        .flatMap(([key, rows]) => {
            const newest = rows[rows.length - 1];
            const ready = rows.filter(isReady);
            const running = rows.filter((row) => isRunning(row, now));
            const usedAt = Math.max(0, ...rows.map((row) => (row.kept_at ? at(row.kept_at) : 0)));
            // An older failure no longer matters once a later try came, or one was used.
            const lost = running.length === 0 && at(newest.created_at) > usedAt && (newest.status === "failed" || newest.status === "working") ? newest : null;
            const first = ready[0] ?? running[0] ?? lost;
            if (!first) return [];
            const state = ready.length > 0 ? "ready" : running.length > 0 ? "working" : "failed";
            const spent = rows.filter((row) => {
                const made = at(row.created_at);
                return made >= countFrom && made > usedAt && (row.result_url !== null || isRunning(row, now));
            }).length;
            const group: PhotoGroup = {
                key,
                newest: newest.id,
                productId: newest.product_id,
                original: newest.source_url,
                replaces: rows.find((row) => row.status === "kept")?.result_url ?? newest.replaces_url,
                state,
                ready,
                working: running.length > 0,
                failure: lost ? (lost.failure ?? "error") : null,
                background: newest.background,
                triesLeft: Math.max(0, triesEach - spent),
                since: state === "working" ? at(first.created_at) : cameBackAt(first),
            };
            return [group];
        })
        .sort((a, b) => a.since - b.since);
}

/** The list as the server has it once `id` was used or turned down: the photo's other tries go with it, the failed ones too. */
export function afterDecision(tries: readonly PhotoTry[], id: string, action: Exclude<PhotoEditAction, "restore">, decidedAt: string): PhotoTry[] {
    const chosen = tries.find((row) => row.id === id);
    if (!chosen) return [...tries];
    return tries.map((row): PhotoTry => {
        if (photoKey(row) !== photoKey(chosen) || row.look !== "clean") return row;
        if (action === "keep") {
            if (row.id === id) return { ...row, status: "kept", kept_at: row.kept_at ?? decidedAt };
            // The one it took the place of is off the product.
            if (row.status === "kept") return { ...row, status: "restored" };
        }
        return row.set_id === null && (row.status === "ready" || row.status === "failed") ? { ...row, status: "dismissed" } : row;
    });
}

/** A photo on a product: the merchant's own, or a professional one that can be taken back. */
export interface PhotoTile {
    key: string;
    product: ShelfProduct;
    photo: string;
    /** A new one is being made of it, or waits for a choice. */
    state: "working" | "ready" | null;
    /** The try it came from, where it is a professional one. */
    from: PhotoTry | null;
}

/** What there is to choose from: each product's main photo while it is still the merchant's own, and the professional ones in use. */
export function photoTiles(products: readonly ShelfProduct[], groups: readonly PhotoGroup[], inUse: readonly PhotoTry[]): { own: PhotoTile[]; done: PhotoTile[] } {
    const tile = (product: ShelfProduct, photo: string, from: PhotoTry | null): PhotoTile => {
        const group = groups.find((g) => g.productId === product.id && (g.replaces === photo || g.original === photo));
        return { key: `${product.id} ${photo}`, product, photo, state: group && group.state !== "failed" ? group.state : null, from };
    };
    const byId = new Map(products.map((product) => [product.id, product]));
    const done = inUse.flatMap((row) => {
        const product = byId.get(row.product_id);
        // A photo beside the others is no other version of the merchant's: there is nothing to bring back in its place.
        return product && row.result_url && (row.look === "clean" || row.season_ends !== null) ? [tile(product, row.result_url, row)] : [];
    });
    const professional = new Set(done.map(({ key }) => key));
    const own = products.flatMap((product) => (product.imageUrl ? [tile(product, product.imageUrl, null)] : [])).filter(({ key }) => !professional.has(key));
    return { own, done };
}

export interface PhotoCost {
    /** How many of them are free. */
    free: number;
    /** How many cost the fee, if they are used. */
    paid: number;
    /** What all of them cost together when every one is used. */
    most: number;
}

/** What `count` new photos can cost. `open` ones, made before and not decided yet, may take the free places first. */
export function costOf(count: number, { freeLeft, feeIqd }: Pick<PhotoEditOffer, "freeLeft" | "feeIqd">, open = 0): PhotoCost {
    const free = Math.min(count, Math.max(0, freeLeft - open));
    const paid = count - free;
    return { free, paid, most: paid * feeIqd };
}
