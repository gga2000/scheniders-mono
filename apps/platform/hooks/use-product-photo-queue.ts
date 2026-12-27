"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { photoEditKeys } from "@/hooks/use-photos-offered";
import { photoShelfKey } from "@/hooks/use-photo-shelf";
import { productImageKeys } from "@/hooks/use-product-images-query";
import { refreshProductRows } from "@/hooks/use-products-query";
import type { WaitingPhoto } from "@/lib/product-photos/queue";
import { productPhotoQueue } from "@/lib/product-photos/send";
import type { ShelfProduct } from "@/lib/product-photos/shelf";

const none: readonly WaitingPhoto[] = [];
const onServer = () => none;

/** The photos on their way for the open shop, and the queue that sends them. */
export function useProductPhotoQueue(enabled: boolean) {
    const { user, tenantId } = useAuth();
    const queryClient = useQueryClient();
    const queue = productPhotoQueue();
    const waiting = useSyncExternalStore(queue.subscribe, queue.snapshot, onServer);
    const userId = user?.id;

    useEffect(() => {
        if (!enabled || !userId || !tenantId) return;
        queue.open({ userId, tenantId }).catch((error: unknown) => console.error("[product-photos] saved photos not read", error));
    }, [enabled, queue, userId, tenantId]);

    useEffect(
        () =>
            queue.onSent((photo) => {
                // The count moves from "waiting" to the product at once; the read below brings the store's own.
                queryClient.setQueryData<ShelfProduct[]>(photoShelfKey(photo.tenantId), (list) =>
                    list?.map((p) => (p.id === photo.productId ? { ...p, photos: p.photos + 1 } : p)),
                );
                if (queue.snapshot().some((p) => p.productId === photo.productId && !p.refused && !p.pro?.landed)) return;
                void queryClient.invalidateQueries({ queryKey: photoShelfKey(photo.tenantId) });
                void queryClient.invalidateQueries({ queryKey: productImageKeys.list(photo.productId) });
                void refreshProductRows(queryClient, photo.tenantId, [photo.productId]);
            }),
        [queue, queryClient],
    );

    // From here on the photo is followed like every other one being made (use-photo-edits).
    useEffect(() => queue.onAsked((photo) => void queryClient.invalidateQueries({ queryKey: photoEditKeys.tries(photo.tenantId) })), [queue, queryClient]);

    return { queue, waiting };
}
