"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { photoEditKeys } from "@/hooks/use-photos-offered";
import { resendUntilAnswered } from "@/lib/connection";
import { clearOfferPhoto, keepOfferPhoto, loadOfferPhotos, startOfferPhoto, undoPhotoEdit } from "@/lib/product-photos/edit-calls";
import { offerSittings, offersToShow, type KeepOfferPhoto, type OfferPhotos, type OfferSitting, type PhotoOffer, type StartOfferPhoto } from "@/lib/product-photos/offers";
import { saveOnce } from "@/lib/save-once";
import { announceDraftFieldsSaved } from "@/lib/store-draft";

/** How often to look while a picture is being made. */
const LOOK_EVERY_MS = 4_000;
const NONE: OfferPhotos = { open: false, mayCreate: false, offers: [], pictures: [] };

export interface OfferPictures {
    /** The shop has offers of its own, or may make one. */
    open: boolean;
    mayCreate: boolean;
    offers: readonly PhotoOffer[];
    sittings: readonly OfferSitting[];
    loading: boolean;
    /** Have a picture made. Doing it again after a lost answer makes it once. */
    start: (picture: Omit<StartOfferPhoto, "id">) => Promise<void>;
    /** Put it on its offer in the store, for what it costs. */
    keep: (keep: KeepOfferPhoto) => Promise<void>;
    /** Let all tries of a picture go. */
    drop: (sitting: OfferSitting) => Promise<void>;
    /** Take the picture off an offer that shows one. */
    clear: (offer: PhotoOffer) => Promise<void>;
}

/** The pictures of the shop's offers (lib/product-photos/offers). */
export function useOfferPhotos(enabled: boolean): OfferPictures {
    const { tenantId, clientReady } = useAuth();
    const queryClient = useQueryClient();
    const queryKey = photoEditKeys.offers(tenantId);
    const query = useQuery({
        queryKey,
        enabled: enabled && clientReady && tenantId !== null,
        queryFn: loadOfferPhotos,
        refetchInterval: ({ state }) => (state.data?.pictures.some((one) => one.status === "working") ? LOOK_EVERY_MS : false),
    });
    const { open, mayCreate, offers, pictures } = query.data ?? NONE;
    const readAgain = useCallback(() => queryClient.invalidateQueries({ queryKey: ["photo-edits", tenantId] }), [queryClient, tenantId]);

    /** The live store has these bundles now: shown here, and told to a store editor that is open. */
    const bundlesAre = useCallback(
        (bundles: unknown[]) => {
            queryClient.setQueryData<OfferPhotos>(photoEditKeys.offers(tenantId), (known) => known && { ...known, offers: offersToShow(bundles) });
            if (tenantId) announceDraftFieldsSaved(tenantId, [{ path: ["commerce", "bundles"], value: bundles }]);
        },
        [queryClient, tenantId],
    );

    const start = useCallback<OfferPictures["start"]>(
        async (picture) => {
            await saveOnce("offer-photo", picture, (id) => startOfferPhoto({ id, ...picture }));
            await queryClient.invalidateQueries({ queryKey: photoEditKeys.offers(tenantId) });
        },
        [queryClient, tenantId],
    );
    const keep = useCallback<OfferPictures["keep"]>(
        async (picture) => {
            try {
                bundlesAre((await resendUntilAnswered(() => keepOfferPhoto(picture))).bundles);
            } finally {
                await readAgain();
            }
        },
        [bundlesAre, readAgain],
    );
    const drop = useCallback<OfferPictures["drop"]>(
        async ({ id, newest }) => {
            await resendUntilAnswered(() => undoPhotoEdit(newest, "dismiss"));
            queryClient.setQueryData<OfferPhotos>(photoEditKeys.offers(tenantId), (known) => known && { ...known, pictures: known.pictures.filter((picture) => (picture.set_id ?? picture.id) !== id) });
        },
        [queryClient, tenantId],
    );
    const clear = useCallback<OfferPictures["clear"]>(async ({ id }) => bundlesAre(await resendUntilAnswered(() => clearOfferPhoto(id))), [bundlesAre]);

    const sittings = useMemo(() => offerSittings(pictures), [pictures]);
    return { open: open && (mayCreate || offers.length > 0), mayCreate, offers, sittings, loading: enabled && query.isPending, start, keep, drop, clear };
}
