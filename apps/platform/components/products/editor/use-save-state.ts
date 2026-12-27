"use client";

import type { ProductEditorFormData, useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";

/** Which plain name each changed field shows under in the bar; any other field is «خيارات أكثر». */
const FIELD_NAME: Partial<Record<keyof ProductEditorFormData, string>> = {
    image_url: "photo",
    clip: "clip",
    name: "name",
    price: "price",
    stock_quantity: "stock",
    compare_at_price: "compareAt",
    cost: "cost",
    floor_price: "floor",
    low_stock_threshold: "alert",
    storefront_stock: "storeShows",
    storefront_sold_out: "storeShows",
    is_visible: "visible",
    status: "visible",
    category_id: "category",
    short_description: "short",
    description: "description",
    feature_cards: "cards",
    part_values: "parts",
    dimensions_width: "size",
    dimensions_depth: "size",
    dimensions_height: "size",
    variant_options: "sizes",
    variants: "sizes",
    track_serials: "serials",
    check_by: "pieceCheck",
};

/** The changed fields as the merchant names them, each once, in the order they were found. */
export function changedNames(fields: readonly (keyof ProductEditorFormData)[]): string[] {
    return [...new Set(fields.map((f) => FIELD_NAME[f] ?? "more"))];
}

/** One thing a new product shows in the bar; a click lands in its field. */
export interface Need {
    key: string;
    done: boolean;
    required: boolean;
    focus: string;
    /** Open it instead of focusing it (the photo's drop zone opens the file picker). */
    click?: boolean;
}

interface SaveStateInput {
    editor: ReturnType<typeof useProductEditor>;
    mode: "create" | "edit";
    /** Quantity only counts for products the stock tracks. */
    hasStock: boolean;
    /** The price is under 1,000 and not confirmed: its chip asks, and the line says to check it. */
    priceToCheck?: boolean;
    /** Gallery photo changes waiting for «احفظ» (added, taken out, moved, described). */
    photosChanged?: number;
    /** Spec changes waiting for «احفظ». */
    specsChanged?: number;
    /** The photos and specs are going up after the product saved: the bar still says it is saving. */
    photosSaving?: boolean;
    /** New product: the category is on the page (the setup guide hides it). */
    withCategory?: boolean;
}

/** What waits for «احفظ»: what a new product still needs, or what changed in a saved one. */
export function useSaveState({ editor, mode, hasStock, priceToCheck = false, photosChanged = 0, specsChanged = 0, photosSaving = false, withCategory = false }: SaveStateInput) {
    const { t } = useLanguage();
    const { formData: f } = editor;
    const saving = editor.saving || photosSaving;
    const saveLabel = saving ? t("productEditor.bar.saving") : mode === "create" ? t("productEditor.bar.add") : t("productEditor.bar.save");

    const all: (Need | false)[] = [
        // The photo's target is its drop zone: a click there opens the file picker, a focus alone did nothing.
        !f.is_supply && { key: "photo", done: !!f.image_url, required: false, focus: "product-photo", click: true },
        { key: "name", done: !!f.name.trim(), required: true, focus: "product-name" },
        // Optional like the photo: a plus until picked, and a click opens its list.
        withCategory && !f.is_supply && { key: "category", done: !!f.category_id, required: false, focus: "product-category", click: true },
        !f.is_supply && { key: "price", done: f.price > 0, required: true, focus: "product-price" },
        hasStock && { key: "stock", done: f.stock_quantity > 0, required: false, focus: "product-stock" },
    ];
    const needs = all.filter((n): n is Need => !!n);
    const missing = needs.filter((n) => n.required && !n.done).length;
    // Ready: say where it goes, since «ضيف المنتج» puts a shown product on the store at once.
    const live = f.status === "active" && f.is_visible;
    const noPhoto = live && !f.is_supply && !f.image_url;
    const head =
        missing === 0
            ? t(priceToCheck ? "productEditor.bar.checkPrice" : noPhoto ? "productEditor.bar.readyNoPhoto" : live ? "productEditor.bar.readyLive" : "productEditor.bar.ready")
            : t(missing === 1 ? "productEditor.bar.left" : "productEditor.bar.needs");
    // Right after «ضيف وواحد ثاني», until a new name is typed: what was added, and a way to it.
    const added = editor.lastAdded && !f.name.trim() ? editor.lastAdded : null;

    // With the small photos changed too, the main photo goes under the one word «الصور».
    const fields = photosChanged > 0 ? [...new Set([...changedNames(editor.changedFields).map((k) => (k === "photo" ? "photos" : k)), "photos"])] : changedNames(editor.changedFields);
    const changes = (specsChanged > 0 ? [...fields, "specs"] : fields).map((key) => ({ key, name: t(`productEditor.field.${key}`) }));
    // Each photo and spec change counts on its own: «الصور» can stand for a new photo and a swap.
    const changed = changes.length + Math.max(0, photosChanged - 1) + Math.max(0, specsChanged - 1);

    return { saving, saveLabel, needs, missing, noPhoto, head, added, changes, changed };
}
