"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { productWriteErrorKey } from "@/lib/product-write-error";
import {
    productImageKeys,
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

type PhotoEdit = Partial<Pick<ProductImage, "alt_text">>;

/** «خليها الرئيسية» on a strip photo: it and the main photo trade places on «احفظ», in one database step. */
export interface MainSwap {
    imageId: string;
    /** The strip photo that becomes the main one. */
    rowUrl: string;
    /** The main photo it replaces, which takes its place in the strip. */
    mainUrl: string;
}

/** What the gallery reads and calls: every change waits here until the product saves. */
export interface PhotoChanges {
    removed: ReadonlySet<string>;
    added: readonly PhotoAddition[];
    /** «احفظ» is sending them: picked photos show a spinner until each one is up. */
    saving: boolean;
    remove: (r: PhotoRemoval) => void;
    restore: (url: string) => void;
    add: (files: File[]) => void;
    drop: (key: string) => void;
    move: (activeId: string, overId: string) => void;
    edit: (id: string, patch: PhotoEdit) => void;
    /** The swap waiting for «احفظ», if any: the page shows its photo as the main one. */
    swap: MainSwap | null;
    /** The same photo again takes the swap back; another photo replaces it. */
    makeMain: (image: ProductImage, mainUrl: string) => void;
    /** A new main photo (upload, link, crop, removal) ends a waiting swap. */
    cancelSwap: () => void;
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
    const queryClient = useQueryClient();
    const [removals, setRemovals] = useState<PhotoRemoval[]>([]);
    const [added, setAdded] = useState<PhotoAddition[]>([]);
    const [order, setOrder] = useState<string[] | null>(null);
    const [edits, setEdits] = useState<Record<string, PhotoEdit>>({});
    const [swap, setSwap] = useState<MainSwap | null>(null);
    const [saving, setSaving] = useState(false);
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
    const edit = useCallback(
        (id: string, patch: PhotoEdit) =>
            setEdits((prev) => {
                // A value back to what is saved is no change: a description typed back leaves nothing in the bar.
                const saved = images.find((img) => img.id === id);
                const next: PhotoEdit = { ...prev[id], ...patch };
                for (const k of Object.keys(next) as (keyof PhotoEdit)[]) {
                    if (saved && (next[k] ?? "") === (saved[k] ?? "")) delete next[k];
                }
                const out = { ...prev };
                if (Object.keys(next).length > 0) out[id] = next;
                else delete out[id];
                return out;
            }),
        [images],
    );

    const makeMain = useCallback((image: ProductImage, mainUrl: string) => {
        setSwap((prev) => (prev?.imageId === image.id ? null : { imageId: image.id, rowUrl: image.image_url, mainUrl }));
    }, []);
    const cancelSwap = useCallback(() => setSwap(null), []);

    const arrange = useCallback(
        (list: readonly ProductImage[]) => {
            const rank = (id: string) => {
                const i = order?.indexOf(id) ?? -1;
                return i < 0 ? Number.MAX_SAFE_INTEGER : i;
            };
            return [...list]
                .sort((a, b) => rank(a.id) - rank(b.id))
                .map((img) => {
                    const shown = edits[img.id] ? { ...img, ...edits[img.id] } : img;
                    return swap?.imageId === img.id ? { ...shown, image_url: swap.mainUrl } : shown;
                });
        },
        [order, edits, swap],
    );

    const orderChanged = !!order && order.some((id, i) => id !== savedIds[i]);
    const count = removals.length + added.length + Object.keys(edits).length + (orderChanged ? 1 : 0) + (swap ? 1 : 0);

    const clear = useCallback(() => {
        added.forEach((a) => URL.revokeObjectURL(a.preview));
        setRemovals([]);
        setAdded([]);
        setOrder(null);
        setEdits({});
        setSwap(null);
    }, [added]);

    /**
     * Runs after the product saved, one write at a time (an imported link rewrites the product's whole
     * list). The main photo swap first, then descriptions, removals, the new order, and new photos last.
     * Only what was sent leaves the held changes: what fails stays for the next «احفظ», and what the
     * merchant changes while this runs waits for the next one too. `createdId` is a product «احفظ» just
     * made: its page closes after this, so what fails is only reported. `swapMain` is the editor's
     * swapMainPhoto: the product row is the editor's, with its version check.
     */
    const apply = useCallback(async (createdId?: string, swapMain?: (imageId: string, mainUrl: string) => Promise<void>): Promise<boolean> => {
        const id = createdId ?? productId;
        if (!id || count === 0) return true;
        const attempt = async (write: () => Promise<unknown>) => {
            try {
                await write();
                return true;
            } catch (err) {
                console.error("[product-photos] change not saved", err);
                return false;
            }
        };
        setSaving(true);
        let failed = 0;

        // The swap goes first and alone: the photo it swaps may also be taken out or moved,
        // so when it is refused nothing else goes and every change waits for the next «احفظ».
        if (swap) {
            const sent = swap;
            try {
                if (!swapMain) throw new Error("no main photo swap for a new product");
                await swapMain(sent.imageId, sent.mainUrl);
            } catch (err) {
                console.error("[product-photos] swap not saved", err);
                setSaving(false);
                toast.error(t(productWriteErrorKey(err)));
                return false;
            }
            // The strip shows the swapped row from the database before the held swap lets go of it.
            await queryClient.invalidateQueries({ queryKey: productImageKeys.list(id) });
            setSwap((prev) => (prev === sent ? null : prev));
        }

        for (const [imageId, patch] of Object.entries(edits)) {
            if (await attempt(() => updateImage.mutateAsync({ id: imageId, data: patch }))) {
                setEdits((prev) => {
                    if (prev[imageId] !== patch) return prev;
                    const rest = { ...prev };
                    delete rest[imageId];
                    return rest;
                });
            } else failed++;
        }
        const gone = new Set<string>();
        for (const r of removals) {
            const done = await attempt(() =>
                r.imageId ? deleteImage.mutateAsync({ id: r.imageId, imageUrl: r.url }) : removeImported.mutateAsync({ productId: id, url: r.url }),
            );
            if (done) {
                if (r.imageId) gone.add(r.imageId);
                setRemovals((prev) => prev.filter((p) => p !== r));
            } else failed++;
        }
        const kept = arrange(images).filter((img) => !gone.has(img.id));
        const sentOrder = order;
        const orderSaved = !orderChanged || (await attempt(() => reorder.mutateAsync({ productId: id, items: kept.map((img, i) => ({ id: img.id, display_order: i })) })));
        if (orderChanged && orderSaved) setOrder((prev) => (prev === sentOrder ? null : prev));
        if (!orderSaved) failed++;
        // New photos go after every kept one (orders can have gaps once a photo was taken out).
        const base = orderChanged && orderSaved ? kept.length : kept.reduce((top, img) => Math.max(top, img.display_order + 1), 0);
        for (const [i, a] of added.entries()) {
            const done = await attempt(async () => {
                const ext = a.file.name.split(".").pop()?.toLowerCase() || "jpg";
                const path = `gallery/${id}/${Date.now()}-${i}.${ext}`;
                const { error } = await supabase.storage.from("product-images").upload(path, a.file, { cacheControl: "3600", upsert: true });
                if (error) throw error;
                const { data } = supabase.storage.from("product-images").getPublicUrl(path);
                await addImage.mutateAsync({ product_id: id, image_url: data.publicUrl, alt_text: "", display_order: base + i });
            });
            if (done) {
                // Off the waiting list the moment it is up, so it never shows twice.
                URL.revokeObjectURL(a.preview);
                setAdded((prev) => prev.filter((p) => p.key !== a.key));
            } else failed++;
        }

        setSaving(false);
        if (failed > 0) toast.error(createdId ? t("productEditor.photos.notAdded", { count: failed }) : t("productEditor.photos.notSaved"));
        return failed === 0;
    }, [productId, count, swap, queryClient, edits, removals, added, images, order, orderChanged, arrange, updateImage, deleteImage, removeImported, reorder, addImage, t]);

    const removed = useMemo(() => new Set(removals.map((r) => r.url)), [removals]);
    const changes: PhotoChanges = { removed, added, saving, remove, restore, add, drop, move, edit, swap, makeMain, cancelSwap, arrange };
    return { count, changes, clear, apply };
}
