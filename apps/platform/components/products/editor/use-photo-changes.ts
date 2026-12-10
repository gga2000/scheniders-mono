"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { supabase } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import {
    useAddProductImageMutation,
    useDeleteProductImageMutation,
    useProductImagesQuery,
    useRemoveProductGalleryUrlMutation,
    useReorderProductImagesMutation,
    useUpdateProductImageMutation,
    type ProductImage,
} from "@/hooks/use-product-images-query";

/** A gallery photo the merchant took out: an uploaded one has its row id, an imported one is only its link. */
export interface PhotoRemoval {
    url: string;
    imageId?: string;
}

/** A photo picked from the computer: shown from there, uploaded only on «احفظ». */
export interface PhotoAddition {
    key: string;
    file: File;
    preview: string;
}

type PhotoEdit = Partial<Pick<ProductImage, "alt_text" | "image_url">>;

/** What the gallery reads and calls: every change waits here until the product saves. */
export interface PhotoChanges {
    removed: ReadonlySet<string>;
    added: readonly PhotoAddition[];
    remove: (r: PhotoRemoval) => void;
    restore: (url: string) => void;
    add: (files: File[]) => void;
    drop: (key: string) => void;
    move: (activeId: string, overId: string) => void;
    edit: (id: string, patch: PhotoEdit) => void;
    /** The saved photos in their new order, with descriptions and swaps applied. */
    arrange: (images: readonly ProductImage[]) => ProductImage[];
}

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Gallery photos follow the save bar like every other field (round 3 rule: one
 * save for everything). Taking a photo out, adding, reordering, describing it
 * or swapping it with the main photo used to write at once, so «رجّع الكل»
 * could not take any of it back. Now nothing leaves until «احفظ».
 */
export function usePhotoChanges(productId?: string) {
    const { t } = useLanguage();
    const { data: images = [] } = useProductImagesQuery(productId);
    const [removals, setRemovals] = useState<PhotoRemoval[]>([]);
    const [added, setAdded] = useState<PhotoAddition[]>([]);
    const [order, setOrder] = useState<string[] | null>(null);
    const [edits, setEdits] = useState<Record<string, PhotoEdit>>({});
    const addImage = useAddProductImageMutation();
    const updateImage = useUpdateProductImageMutation();
    const reorder = useReorderProductImagesMutation();
    const deleteImage = useDeleteProductImageMutation();
    const removeImported = useRemoveProductGalleryUrlMutation();

    // Previews are blob links into memory: let them go when the page closes.
    const previews = useRef<PhotoAddition[]>([]);
    useEffect(() => {
        previews.current = added;
    }, [added]);
    useEffect(() => () => previews.current.forEach((a) => URL.revokeObjectURL(a.preview)), []);

    const remove = useCallback((r: PhotoRemoval) => {
        setRemovals((prev) => (prev.some((p) => p.url === r.url) ? prev : [...prev, r]));
    }, []);
    const restore = useCallback((url: string) => setRemovals((prev) => prev.filter((p) => p.url !== url)), []);

    const add = useCallback(
        (files: File[]) => {
            const ok = files.filter((file) => {
                if (!file.type.startsWith("image/")) toast.error(t("products.ed.gallery.onlyImages"));
                else if (file.size > MAX_BYTES) toast.error(t("products.ed.gallery.tooBig"));
                else return true;
                return false;
            });
            setAdded((prev) => [...prev, ...ok.map((file) => ({ key: crypto.randomUUID(), file, preview: URL.createObjectURL(file) }))]);
        },
        [t],
    );
    const drop = useCallback(
        (key: string) => {
            const gone = added.find((a) => a.key === key);
            if (gone) URL.revokeObjectURL(gone.preview);
            setAdded((prev) => prev.filter((a) => a.key !== key));
        },
        [added],
    );

    const savedIds = useMemo(() => images.map((img) => img.id), [images]);
    const move = useCallback(
        (activeId: string, overId: string) => {
            setOrder((prev) => {
                const ids = prev ?? savedIds;
                return arrayMove(ids, ids.indexOf(activeId), ids.indexOf(overId));
            });
        },
        [savedIds],
    );
    const edit = useCallback((id: string, patch: PhotoEdit) => setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } })), []);

    const arrange = useCallback(
        (list: readonly ProductImage[]) => {
            const rank = (id: string) => {
                const i = order?.indexOf(id) ?? -1;
                return i < 0 ? Number.MAX_SAFE_INTEGER : i;
            };
            return [...list].sort((a, b) => rank(a.id) - rank(b.id)).map((img) => (edits[img.id] ? { ...img, ...edits[img.id] } : img));
        },
        [order, edits],
    );

    const orderChanged = !!order && order.some((id, i) => id !== savedIds[i]);
    const count = removals.length + added.length + Object.keys(edits).length + (orderChanged ? 1 : 0);

    const clear = useCallback(() => {
        added.forEach((a) => URL.revokeObjectURL(a.preview));
        setRemovals([]);
        setAdded([]);
        setOrder(null);
        setEdits({});
    }, [added]);

    /**
     * Runs after the product saved, one write at a time (an imported link rewrites the product's whole
     * list). Descriptions and swaps first, then removals, the new order, and new photos last, after the rest.
     * What fails stays marked and in the bar, so the next save tries it again.
     */
    const apply = useCallback(async (): Promise<boolean> => {
        if (!productId || count === 0) return true;
        const attempt = async (write: () => Promise<unknown>) => {
            try {
                await write();
                return true;
            } catch (err) {
                console.error("[product-photos] change not saved", err);
                return false;
            }
        };

        const editsLeft: Record<string, PhotoEdit> = {};
        for (const [id, patch] of Object.entries(edits)) {
            if (!(await attempt(() => updateImage.mutateAsync({ id, data: patch })))) editsLeft[id] = patch;
        }
        const removalsLeft: PhotoRemoval[] = [];
        for (const r of removals) {
            const done = await attempt(() =>
                r.imageId ? deleteImage.mutateAsync({ id: r.imageId, imageUrl: r.url }) : removeImported.mutateAsync({ productId, url: r.url }),
            );
            if (!done) removalsLeft.push(r);
        }
        const gone = new Set(removals.filter((r) => r.imageId && !removalsLeft.includes(r)).map((r) => r.imageId));
        const kept = arrange(images).filter((img) => !gone.has(img.id));
        const orderSaved = !orderChanged || (await attempt(() => reorder.mutateAsync({ productId, items: kept.map((img, i) => ({ id: img.id, display_order: i })) })));
        // New photos go after every kept one (orders can have gaps once a photo was taken out).
        const base = orderChanged && orderSaved ? kept.length : kept.reduce((top, img) => Math.max(top, img.display_order + 1), 0);
        const addedLeft: PhotoAddition[] = [];
        for (const [i, a] of added.entries()) {
            const done = await attempt(async () => {
                const ext = a.file.name.split(".").pop()?.toLowerCase() || "jpg";
                const path = `gallery/${productId}/${Date.now()}-${i}.${ext}`;
                const { error } = await supabase.storage.from("product-images").upload(path, a.file, { cacheControl: "3600", upsert: true });
                if (error) throw error;
                const { data } = supabase.storage.from("product-images").getPublicUrl(path);
                await addImage.mutateAsync({ product_id: productId, image_url: data.publicUrl, alt_text: "", display_order: base + i });
            });
            if (done) URL.revokeObjectURL(a.preview);
            else addedLeft.push(a);
        }

        setEdits(editsLeft);
        setRemovals(removalsLeft);
        setAdded(addedLeft);
        if (orderSaved) setOrder(null);
        const failed = Object.keys(editsLeft).length + removalsLeft.length + addedLeft.length + (orderSaved ? 0 : 1);
        if (failed > 0) toast.error(t("productEditor.photos.notSaved"));
        return failed === 0;
    }, [productId, count, edits, removals, added, images, orderChanged, arrange, updateImage, deleteImage, removeImported, reorder, addImage, t]);

    const removed = useMemo(() => new Set(removals.map((r) => r.url)), [removals]);
    const changes: PhotoChanges = { removed, added, remove, restore, add, drop, move, edit, arrange };
    return { count, changes, clear, apply };
}
