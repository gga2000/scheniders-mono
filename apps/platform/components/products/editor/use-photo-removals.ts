"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { useDeleteProductImageMutation, useRemoveProductGalleryUrlMutation } from "@/hooks/use-product-images-query";

/** A gallery photo the merchant took out: an uploaded one has its row id, an imported one is only its link. */
export interface PhotoRemoval {
    url: string;
    imageId?: string;
}

/** What the gallery needs: which photos are out, and the two ways to change that. */
export interface PhotoRemovals {
    removed: ReadonlySet<string>;
    remove: (r: PhotoRemoval) => void;
    restore: (url: string) => void;
}

/**
 * Taking a photo out waits for the save bar like every other change (round 3:
 * one save rule). A photo used to be deleted, file and all, the moment its
 * small X was clicked, and «رجّعه» could not bring it back.
 */
export function usePhotoRemovals(productId?: string) {
    const { t } = useLanguage();
    const [removals, setRemovals] = useState<PhotoRemoval[]>([]);
    const deleteImage = useDeleteProductImageMutation();
    const removeImported = useRemoveProductGalleryUrlMutation();

    const remove = useCallback((r: PhotoRemoval) => {
        setRemovals((prev) => (prev.some((p) => p.url === r.url) ? prev : [...prev, r]));
    }, []);
    const restore = useCallback((url: string) => setRemovals((prev) => prev.filter((p) => p.url !== url)), []);
    const clear = useCallback(() => setRemovals([]), []);
    const removed = useMemo(() => new Set(removals.map((r) => r.url)), [removals]);

    /** Runs after the product saved. One at a time: an imported link rewrites the product's whole list. */
    const apply = useCallback(async (): Promise<boolean> => {
        if (!productId || removals.length === 0) return true;
        const failed: PhotoRemoval[] = [];
        for (const r of removals) {
            try {
                if (r.imageId) await deleteImage.mutateAsync({ id: r.imageId, imageUrl: r.url });
                else await removeImported.mutateAsync({ productId, url: r.url });
            } catch (err) {
                console.error("[product-photos] not removed", err);
                failed.push(r);
            }
        }
        // What failed stays marked and in the bar, so the next save tries it again.
        setRemovals(failed);
        if (failed.length > 0) toast.error(t("products.ed.gallery.removeFailed"));
        return failed.length === 0;
    }, [productId, removals, deleteImage, removeImported, t]);

    return { count: removals.length, removed, remove, restore, clear, apply };
}
