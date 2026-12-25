"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { photoShelfKey } from "@/hooks/use-photo-shelf";
import { productImageKeys } from "@/hooks/use-product-images-query";
import { refreshProductRows } from "@/hooks/use-products-query";
import { resendUntilAnswered } from "@/lib/connection";
import { buyPhotoPack, keepPhotoEdit, keepPhotoSet, loadPhotoEditOffer, PhotoEditRefused, saveShopLook, startManyPhotos, startPhotoEdit, undoPhotoEdit } from "@/lib/product-photos/edit-calls";
import { afterDecision, groupTries, monthStart, nextGiveUp, photoKey, photoTry, type PhotoGroup, type PhotoTry } from "@/lib/product-photos/edit-groups";
import { MOST_AT_ONCE, type PhotoBackground, type PhotoEditOffer, type PhotoEditRefusal, type PhotoFix, type StartMany, type StartPhotoEditRequest } from "@/lib/product-photos/edits";
import { afterSetDecision, groupSets, mainOf, type PhotoSet } from "@/lib/product-photos/photo-sets";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import type { ShopLook } from "@/lib/product-photos/shop-look";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { saveOnce } from "@/lib/save-once";
import { supabase } from "@/lib/supabase";

export const photoEditKeys = {
    offer: (tenantId: string | null) => ["photo-edits", tenantId, "offer"] as const,
    tries: (tenantId: string | null) => ["photo-edits", tenantId, "tries"] as const,
    inUse: (tenantId: string | null) => ["photo-edits", tenantId, "in-use"] as const,
};

/** How often to look while a photo is being made. Hidden pages do not look. */
const LOOK_EVERY_MS = 4_000;
/** Photos asked for one by one, side by side: quicker than one by one, and still light on a weak line. */
const AT_ONCE = 3;
/** Limits of the whole shop: the photos after the first refused one would hear the same. */
const SHOP_LIMITS: ReadonlySet<PhotoEditRefusal> = new Set(["free", "month", "busy", "demo", "off"]);

const TRY_COLUMNS = "id, product_id, source_url, replaces_url, background, status, result_url, failure, created_at, finished_at, kept_at, price_iqd, look, words, side_url, set_id, in_set, season_ends";
const none: readonly PhotoTry[] = [];

type Offer = Awaited<ReturnType<typeof loadPhotoEditOffer>>;

/** A photo to be made: `id` is given when it is sent. */
export type NewPhoto = Omit<StartPhotoEditRequest, "id">;

/** Main photos of many products, all to be made in one look. */
export type ManyPhotos = Omit<StartMany, "photos"> & { photos: readonly { productId: string; photoUrl: string }[] };

export interface PhotoEdits {
    offer: PhotoEditOffer;
    /** Photos being made or waiting for a choice, the first to come back first. */
    groups: readonly PhotoGroup[];
    /** Photos of one product made in one sitting, the latest sitting first. */
    sets: readonly PhotoSet[];
    /** Have photos of a set made. Answers as `start` does. */
    startSet: (photos: readonly NewPhoto[]) => Promise<PhotoEditRefusal[]>;
    /** Put the ticked photos of a set on the product and let its others go. Says what they cost. */
    keepSet: (set: PhotoSet, ids: readonly string[]) => Promise<number>;
    /** Buy a pack of photos from the wallet. Doing it again after a lost answer buys it once. */
    buyPack: (photos: number) => Promise<void>;
    /** Let all photos of a set go. */
    dropSet: (set: PhotoSet) => Promise<void>;
    /** Have new photos made. Says why for each one the server would not start. Rejects when no answer came; doing it again is safe. */
    start: (photos: readonly { productId: string; photo: string }[], background: PhotoBackground, fix?: PhotoFix) => Promise<PhotoEditRefusal[]>;
    /** Have photos of many products made, up to a whole shop. Answers as `start` does. */
    startMany: (many: ManyPhotos) => Promise<PhotoEditRefusal[]>;
    /** Keep the look that every new photo of the shop gets. */
    saveLook: (look: ShopLook) => Promise<void>;
    /** Put a new photo on its product. */
    keep: (one: PhotoTry) => Promise<void>;
    /** Leave the photo on the product as it is, and let its new ones go. */
    turnDown: (group: PhotoGroup) => Promise<void>;
    /** Bring the merchant's own photo back in the place of a new one. */
    restore: (one: PhotoTry) => Promise<void>;
}

/** Whether professional photos are offered to this shop, for the pages that only lead to them. */
export function usePhotosOffered(enabled: boolean): boolean {
    const { tenantId, clientReady } = useAuth();
    const { data } = useQuery({ queryKey: photoEditKeys.offer(tenantId), enabled: enabled && clientReady && tenantId !== null, queryFn: loadPhotoEditOffer, staleTime: 5 * 60_000 });
    return data?.offer.on ?? false;
}

/**
 * Professional photos (lib/product-photos/edits): what the shop may make, what
 * is being made and what waits for a choice. `edits` is null where the tool is
 * switched off or could not be read, and the photo page then looks as it always did.
 */
export function usePhotoEdits(enabled: boolean): { edits: PhotoEdits | null; loading: boolean } {
    const { tenantId, clientReady } = useAuth();
    const queryClient = useQueryClient();
    const ready = enabled && clientReady && tenantId !== null;

    const offerQuery = useQuery({ queryKey: photoEditKeys.offer(tenantId), enabled: ready, queryFn: loadPhotoEditOffer });
    const offer = offerQuery.data?.offer.on ? offerQuery.data.offer : null;
    const phoneAhead = offerQuery.data?.phoneAhead ?? 0;

    const triesQuery = useQuery({
        queryKey: photoEditKeys.tries(tenantId),
        enabled: ready && offer !== null,
        staleTime: 0,
        refetchInterval: ({ state }) => (nextGiveUp(state.data ?? none, Date.now() - phoneAhead) === null ? false : LOOK_EVERY_MS),
        queryFn: async () => {
            // Whatever is still open, and all of this month: that is what the tries left are counted from.
            const since = monthStart(Date.now() - phoneAhead).toISOString();
            const { data, error } = await supabase
                .from("product_photo_edits")
                .select(TRY_COLUMNS)
                .eq("tenant_id", tenantId ?? "")
                .or(`status.in.(working,ready,failed),created_at.gte.${since}`)
                .order("created_at", { ascending: false })
                .limit(1000);
            if (error) throw error;
            return z.array(photoTry).parse(data);
        },
    });
    const tries = triesQuery.data ?? none;

    // A try that never comes back is given up while the page stands still.
    const [now, setNow] = useState(() => Date.now());
    const giveUpAt = nextGiveUp(tries, now - phoneAhead);
    useEffect(() => {
        if (giveUpAt === null) return;
        const timer = setTimeout(() => setNow(Date.now()), Math.max(0, giveUpAt + phoneAhead - Date.now()) + 100);
        return () => clearTimeout(timer);
    }, [giveUpAt, phoneAhead]);

    /** Photos turned down here, by their latest try. The server lets a try that still runs be, so it would come up again as failed. */
    const [turnedDown, setTurnedDown] = useState<ReadonlyMap<string, string>>(() => new Map());
    const triesEach = offer?.triesEach ?? 0;
    const groups = useMemo(
        () => groupTries(tries, now - phoneAhead, triesEach).filter((group) => turnedDown.get(group.key) !== group.newest),
        [tries, now, phoneAhead, triesEach, turnedDown],
    );
    const sets = useMemo(() => groupSets(tries, now - phoneAhead).filter((set) => !turnedDown.has(set.id)), [tries, now, phoneAhead, turnedDown]);

    const changeTries = useCallback(
        async (change: (rows: PhotoTry[]) => PhotoTry[]) => {
            const queryKey = photoEditKeys.tries(tenantId);
            // An answer already on its way was read before the change.
            await queryClient.cancelQueries({ queryKey });
            queryClient.setQueryData<PhotoTry[]>(queryKey, (rows) => rows && change(rows));
        },
        [queryClient, tenantId],
    );

    /** One photo took the place of another: shown at once here, read again by the pages that list it. */
    const swapped = useCallback(
        (productId: string, from: readonly (string | null)[], to: string) => {
            const shelf = photoShelfKey(tenantId);
            queryClient.setQueryData<ShelfProduct[]>(shelf, (list) => list?.map((p) => (p.id === productId && from.includes(p.imageUrl) ? { ...p, imageUrl: to } : p)));
            void queryClient.invalidateQueries({ queryKey: shelf, refetchType: "none" });
            void queryClient.invalidateQueries({ queryKey: photoEditKeys.inUse(tenantId) });
            void queryClient.invalidateQueries({ queryKey: productImageKeys.list(productId) });
            void refreshProductRows(queryClient, tenantId, [productId]);
        },
        [queryClient, tenantId],
    );

    const readAgain = useCallback(() => queryClient.invalidateQueries({ queryKey: ["photo-edits", tenantId] }), [queryClient, tenantId]);

    const setLeft = useCallback(
        (left: Partial<Pick<PhotoEditOffer, "freeLeft" | "packLeft">>) => {
            queryClient.setQueryData<Offer>(photoEditKeys.offer(tenantId), (known) => known && { ...known, offer: { ...known.offer, ...left } });
        },
        [queryClient, tenantId],
    );

    const buyPack = useCallback<PhotoEdits["buyPack"]>(
        async (photos) => {
            const packLeft = await saveOnce("photo-pack", { photos }, (id) => buyPhotoPack(id, photos));
            setLeft({ packLeft });
        },
        [setLeft],
    );

    const startSet = useCallback<PhotoEdits["startSet"]>(
        async (photos) => {
            const left = [...photos];
            const refusals: PhotoEditRefusal[] = [];
            const lane = async () => {
                for (let next = left.shift(); next; next = left.shift()) {
                    const photo = next;
                    try {
                        // Asked for again after a lost answer, the same photo carries the same id and is made once.
                        await saveOnce("photo-edit", photo, (id) => startPhotoEdit({ id, ...photo }));
                    } catch (error) {
                        if (!(error instanceof PhotoEditRefused)) {
                            left.length = 0;
                            throw error;
                        }
                        const { code } = error;
                        refusals.push(code);
                        if (SHOP_LIMITS.has(code)) refusals.push(...left.splice(0).map(() => code));
                    }
                }
            };
            const lanes = await Promise.allSettled(Array.from({ length: AT_ONCE }, lane));
            await queryClient.invalidateQueries({ queryKey: photoEditKeys.tries(tenantId) });
            const cut = lanes.find((result) => result.status === "rejected");
            if (cut) throw cut.reason;
            return refusals;
        },
        [queryClient, tenantId],
    );

    const start = useCallback<PhotoEdits["start"]>(
        (photos, background, fix) => startSet(photos.map(({ productId, photo: photoUrl }) => ({ productId, photoUrl, background, fix }))),
        [startSet],
    );

    /** The ids that photos of many were sent with, until that is answered: sent again they are made once. */
    const sentAs = useRef(new Map<string, string>());
    const startMany = useCallback<PhotoEdits["startMany"]>(
        async ({ photos, ...how }) => {
            const asked = photos.map((photo) => {
                const key = JSON.stringify([how, photo]);
                const id = sentAs.current.get(key) ?? crypto.randomUUID();
                sentAs.current.set(key, id);
                return { key, photo: { id, ...photo } };
            });
            const refusals: PhotoEditRefusal[] = [];
            try {
                for (let from = 0; from < asked.length; from += MOST_AT_ONCE) {
                    const part = asked.slice(from, from + MOST_AT_ONCE);
                    try {
                        refusals.push(...(await resendUntilAnswered(() => startManyPhotos({ ...how, photos: part.map(({ photo }) => photo) }))));
                    } catch (error) {
                        if (!(error instanceof PhotoEditRefused)) throw error;
                        const { code } = error;
                        refusals.push(...part.map(() => code));
                    }
                    for (const { key } of part) sentAs.current.delete(key);
                }
            } finally {
                await queryClient.invalidateQueries({ queryKey: photoEditKeys.tries(tenantId) });
            }
            return refusals;
        },
        [queryClient, tenantId],
    );

    const saveLook = useCallback<PhotoEdits["saveLook"]>(
        async (look) => {
            const shopLook = await resendUntilAnswered(() => saveShopLook(look));
            queryClient.setQueryData<Offer>(photoEditKeys.offer(tenantId), (known) => known && { ...known, offer: { ...known.offer, shopLook } });
        },
        [queryClient, tenantId],
    );

    const keepSet = useCallback<PhotoEdits["keepSet"]>(
        async (set, ids) => {
            const { feeIqd, freeLeft, packLeft } = await resendUntilAnswered(() => keepPhotoSet(ids)).catch((error: unknown) => {
                void readAgain();
                throw error;
            });
            setLeft({ freeLeft, packLeft });
            const known = queryClient.getQueryData<PhotoTry[]>(photoEditKeys.tries(tenantId)) ?? [];
            const main = mainOf(known, ids);
            await changeTries((rows) => afterSetDecision(rows, set.id, ids, new Date().toISOString()));
            // The ones beside it change no photo in the list, and their pages read again all the same.
            void queryClient.invalidateQueries({ queryKey: photoShelfKey(tenantId) });
            swapped(set.productId, main ? [set.replaces, set.original] : [], main?.result_url ?? set.replaces);
            // An earlier clean photo of the same original left the product: only the server knows which.
            if (main) await readAgain();
            return feeIqd;
        },
        [queryClient, tenantId, changeTries, swapped, readAgain, setLeft],
    );

    const dropSet = useCallback<PhotoEdits["dropSet"]>(
        async ({ id, photos }) => {
            setTurnedDown((known) => new Map(known).set(id, id));
            try {
                await resendUntilAnswered(() => undoPhotoEdit(photos[0].id, "dismiss"));
            } catch (error) {
                setTurnedDown((known) => new Map([...known].filter(([gone]) => gone !== id)));
                throw error;
            }
            await changeTries((rows) => afterSetDecision(rows, id, [], new Date().toISOString()));
        },
        [changeTries],
    );

    const keep = useCallback<PhotoEdits["keep"]>(
        async (one) => {
            const { freeLeft, packLeft } = await resendUntilAnswered(() => keepPhotoEdit(one.id)).catch((error: unknown) => {
                void readAgain();
                throw error;
            });
            setLeft({ freeLeft, packLeft });
            const known = queryClient.getQueryData<PhotoTry[]>(photoEditKeys.tries(tenantId)) ?? [];
            const sisters = known.filter((row) => row.status === "kept" && row.look === "clean" && photoKey(row) === photoKey(one)).map((row) => row.result_url);
            await changeTries((rows) => afterDecision(rows, one.id, "keep", new Date().toISOString()));
            if (one.result_url) swapped(one.product_id, [one.replaces_url, one.source_url, ...sisters], one.result_url);
            if (one.season_ends) await readAgain();
        },
        [queryClient, tenantId, changeTries, swapped, readAgain, setLeft],
    );

    const turnDown = useCallback<PhotoEdits["turnDown"]>(
        async ({ key, newest }) => {
            // Gone from the screen at once: the photo on the product does not change, so there is nothing to wait for.
            setTurnedDown((known) => new Map(known).set(key, newest));
            try {
                await resendUntilAnswered(() => undoPhotoEdit(newest, "dismiss"));
            } catch (error) {
                setTurnedDown((known) => new Map([...known].filter(([photo]) => photo !== key)));
                throw error;
            }
            await changeTries((rows) => afterDecision(rows, newest, "dismiss", new Date().toISOString()));
        },
        [changeTries],
    );

    const restore = useCallback<PhotoEdits["restore"]>(
        async (one) => {
            await resendUntilAnswered(() => undoPhotoEdit(one.id, "restore")).catch((error: unknown) => {
                void readAgain();
                throw error;
            });
            await changeTries((rows) => rows.map((row) => (row.id === one.id ? { ...row, status: "restored" } : row)));
            queryClient.setQueryData<PhotoTry[]>(photoEditKeys.inUse(tenantId), (rows) => rows?.filter((row) => row.id !== one.id));
            // Under a season's photo is the one it stood in for, which may be a professional one.
            swapped(one.product_id, [one.result_url], one.season_ends ? one.replaces_url : one.source_url);
        },
        [queryClient, tenantId, changeTries, swapped, readAgain],
    );

    const read = triesQuery.data !== undefined;
    const edits = useMemo<PhotoEdits | null>(
        () => (offer && read ? { offer, groups, sets, start, startSet, startMany, saveLook, keep, keepSet, buyPack, turnDown, dropSet, restore } : null),
        [offer, read, groups, sets, start, startSet, startMany, saveLook, keep, keepSet, buyPack, turnDown, dropSet, restore],
    );
    return { edits, loading: ready && (offerQuery.isPending || (offer !== null && triesQuery.isPending)) };
}

const inUseRow = photoTry.extend({
    products: z.object({ image_url: z.string().nullable(), product_images: z.array(z.object({ image_url: z.string() })) }).nullable(),
});

/** The professional photos on the shop's products now, the latest first. One taken off its product by hand is left out. */
export function usePhotosInUse(enabled = true): { photos: readonly PhotoTry[]; loading: boolean } {
    const { tenantId, clientReady } = useAuth();
    const query = useQuery({
        queryKey: photoEditKeys.inUse(tenantId),
        enabled: enabled && clientReady && tenantId !== null,
        queryFn: async () => {
            const rows = await fetchAllPages((from, to) =>
                supabase
                    .from("product_photo_edits")
                    .select(`${TRY_COLUMNS}, products(image_url, product_images(image_url))`)
                    .eq("tenant_id", tenantId ?? "")
                    .eq("status", "kept")
                    .order("kept_at", { ascending: false })
                    .order("id")
                    .range(from, to),
            );
            return z
                .array(inUseRow)
                .parse(rows)
                .filter(({ products, result_url }) => products && (products.image_url === result_url || products.product_images.some((image) => image.image_url === result_url)))
                .map((row): PhotoTry => photoTry.parse(row));
        },
    });
    return { photos: query.data ?? none, loading: query.isPending };
}
