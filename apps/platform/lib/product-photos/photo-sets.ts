import { GIVE_UP_MS, type PhotoTry, type ReadyTry } from "./edit-groups";
import type { PhotoBackground, PhotoEditOffer, PhotoEditRow } from "./edits";
import type { PhotoLook } from "./looks";

/**
 * The photos of a product made in one sitting (product_photo_edits.set_id):
 * the four of a set and whatever was added to them. They are decided together:
 * the merchant uses the ones he ticks and the rest go. Pure rules, the same as
 * in the database (keep_photo_edits); the reading is in hooks/use-photo-edits.
 */

export interface SetPhoto {
    id: string;
    look: PhotoLook;
    /** The merchant's own words for the place, with the look `words`. */
    words: string | null;
    state: "ready" | "working" | "failed";
    /** The new photo, once there is one. */
    url: string | null;
    failure: NonNullable<PhotoEditRow["failure"]> | null;
    /** It is one of the four that share a price. */
    inSet: boolean;
    createdAt: number;
}

export interface PhotoSet {
    id: string;
    productId: string;
    /** The merchant's photo they are all made of. */
    original: string;
    /** The photo on the product now, whose place the clean one takes. */
    replaces: string;
    /** The second photo, of another side, where one was given. */
    side: string | null;
    background: PhotoBackground;
    /** In the order they were asked for. */
    photos: readonly SetPhoto[];
    working: number;
    ready: number;
    /** What the ones used before were worth, of the four that share a price. */
    worth: number;
    /** The looks of the four that were used before. */
    used: readonly PhotoLook[];
    /** The day its season's photos go by themselves. Null for a sitting of no season. */
    seasonEnds: string | null;
}

const lookKey = ({ look, words }: Pick<PhotoTry, "look" | "words">): string => `${look} ${words ?? ""}`;

/** The sittings with something to look at or to wait for, the latest first. */
export function groupSets(tries: readonly PhotoTry[], now: number): PhotoSet[] {
    const bySet = new Map<string, PhotoTry[]>();
    for (const row of [...tries].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))) {
        if (row.set_id === null) continue;
        const rows = bySet.get(row.set_id);
        if (rows) rows.push(row);
        else bySet.set(row.set_id, [row]);
    }
    return [...bySet.entries()]
        .flatMap(([id, rows]) => {
            const decided = rows.some(({ status }) => status === "kept" || status === "restored" || status === "dismissed");
            const photos = rows.flatMap((row, place): SetPhoto[] => {
                const state = stateOf(row, now);
                if (!state) return [];
                // A failure matters until the look is tried again or the sitting is decided.
                if (state === "failed" && (decided || rows.slice(place + 1).some((later) => lookKey(later) === lookKey(row)))) return [];
                return [{ id: row.id, look: row.look, words: row.words, state, url: state === "ready" ? row.result_url : null, failure: state === "failed" ? (row.failure ?? "error") : null, inSet: row.in_set, createdAt: Date.parse(row.created_at) }];
            });
            const newest = rows.at(-1);
            if (!newest || photos.length === 0) return [];
            const kept = rows.filter((row) => row.in_set && row.kept_at !== null);
            const set: PhotoSet = {
                id,
                productId: newest.product_id,
                original: newest.source_url,
                replaces: newest.replaces_url,
                side: rows.findLast((row) => row.side_url !== null)?.side_url ?? null,
                background: newest.background,
                photos,
                working: photos.filter(({ state }) => state === "working").length,
                ready: photos.filter(({ state }) => state === "ready").length,
                worth: kept.reduce((sum, row) => sum + row.price_iqd, 0),
                used: kept.map(({ look }) => look),
                seasonEnds: rows.findLast((row) => row.season_ends !== null)?.season_ends ?? null,
            };
            return [set];
        })
        .sort((a, b) => b.photos[0].createdAt - a.photos[0].createdAt);
}

function stateOf(row: PhotoTry, now: number): SetPhoto["state"] | null {
    if (row.status === "ready") return row.result_url ? "ready" : null;
    if (row.status === "working") return now - Date.parse(row.created_at) < GIVE_UP_MS ? "working" : "failed";
    return row.status === "failed" ? "failed" : null;
}

type Prices = Pick<PhotoEditOffer, "freeLeft" | "packLeft" | "feeIqd" | "lookFeeIqd" | "setFeeIqd">;
type Priced = Pick<SetPhoto, "look" | "inSet">;

/** What using some photos takes: from the free ones, from a pack, and from the wallet. */
export interface SetPrice {
    free: number;
    pack: number;
    iqd: number;
}

/**
 * What using these photos takes. The four of a set never cost more than their
 * price together, so a set takes two free ones and not four. The dearest go
 * first: to the free ones, then to a pack, and the wallet pays the rest. A
 * clean photo costs less than one of a pack and is never taken from there.
 */
export function priceOf(photos: readonly Priced[], prices: Prices, before: Pick<PhotoSet, "worth" | "used"> = { worth: 0, used: [] }): SetPrice {
    const price: SetPrice = { free: 0, pack: 0, iqd: 0 };
    let worth = before.worth;
    const seen = new Set(before.used);
    for (const { look, inSet } of [...photos].sort((a, b) => Number(a.look === "clean") - Number(b.look === "clean"))) {
        let fee = look === "clean" ? prices.feeIqd : prices.lookFeeIqd;
        // A second photo of the same look is not one of the four.
        if (inSet && !seen.has(look)) {
            seen.add(look);
            fee = Math.min(fee, Math.max(0, prices.setFeeIqd - worth));
            worth += fee;
        }
        if (fee === 0) continue;
        if (price.free < prices.freeLeft) price.free += 1;
        else if (look !== "clean" && price.pack < prices.packLeft) price.pack += 1;
        else price.iqd += fee;
    }
    return price;
}

/** Photos decided together, with what their sitting was worth before. */
export interface Batch {
    photos: readonly Priced[];
    before?: Pick<PhotoSet, "worth" | "used">;
}

/** What several sittings take when they are used one after the other: each leaves fewer free ones and less of a pack to the next. */
export function priceOfAll(batches: readonly Batch[], prices: Prices): SetPrice {
    return batches.reduce<SetPrice>(
        (sum, { photos, before }) => {
            const price = priceOf(photos, { ...prices, freeLeft: prices.freeLeft - sum.free, packLeft: prices.packLeft - sum.pack }, before);
            return { free: sum.free + price.free, pack: sum.pack + price.pack, iqd: sum.iqd + price.iqd };
        },
        { free: 0, pack: 0, iqd: 0 },
    );
}

/** The list as the server has it once a sitting was decided: `used` are on the product, the rest of it is gone, and what still runs is left alone. */
export function afterSetDecision(tries: readonly PhotoTry[], setId: string, used: readonly string[], decidedAt: string): PhotoTry[] {
    return tries.map((row): PhotoTry => {
        if (row.set_id !== setId) return row;
        if (used.includes(row.id)) return { ...row, status: "kept", kept_at: row.kept_at ?? decidedAt };
        return row.status === "ready" || row.status === "failed" ? { ...row, status: "dismissed" } : row;
    });
}

/** The photo among those used that takes the main place on the product: the clean one, or a season's. */
export const mainOf = (tries: readonly PhotoTry[], ids: readonly string[]): ReadyTry | null =>
    tries.find((row): row is ReadyTry => ids.includes(row.id) && (row.look === "clean" || row.season_ends !== null) && row.result_url !== null) ?? null;
