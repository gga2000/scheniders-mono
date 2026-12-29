"use client";

import { useRef } from "react";
import { amountOf, productSoldBy } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";

/**
 * Units on the shelf. A product sold in sizes keeps its stock on its sizes
 * (B10), so its shelf count is the total of its enabled sizes.
 */
export function shelfStock(formData: ProductEditorFormData): { stock: number; bySize: boolean } {
    const sizes = formData.variants.filter((v) => v.is_enabled !== false);
    if (sizes.length === 0) return { stock: formData.stock_quantity, bySize: false };
    return { stock: sizes.reduce((sum, v) => sum + (v.stock_quantity || 0), 0), bySize: true };
}

/** What the store shows: the real count (and it keeps selling at 0), the merchant's own number, or sold out. */
export type StoreShows = "shelf" | "own" | "out";

export function storeShows(formData: Pick<ProductEditorFormData, "storefront_sold_out" | "storefront_stock">): StoreShows {
    if (formData.storefront_sold_out) return "out";
    return formData.storefront_stock != null ? "own" : "shelf";
}

interface StockStateInput {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** Held by open orders. */
    reservedQuantity?: number;
    isNew: boolean;
}

/** The product's stock and what the store shows of it, in the unit it is sold by. */
export function useStockState({ formData, updateField, reservedQuantity = 0, isNew }: StockStateInput) {
    const { t } = useLanguage();
    const { stock, bySize } = shelfStock(formData);
    const available = stock - reservedQuantity;
    const setStock = (n: number) => updateField("stock_quantity", Math.max(0, n));
    // Sold by the kilo (idea 18): counts are whole steps, read and typed as kilos.
    const by = productSoldBy(formData);
    const amt = (steps: number) => (by ? String(amountOf(steps, by.step)) : String(steps));
    const unitWord = by ? t(`sellUnit.${by.unit}`) : t("productEditor.stock.pieces");

    // The store's own number is remembered while another choice is picked, so picking it again brings it back.
    const shows = storeShows(formData);
    const lastOwn = useRef<number | null>(null);
    const choose = (next: StoreShows) => {
        if (formData.storefront_stock != null) lastOwn.current = formData.storefront_stock;
        if (next === "out") {
            updateField("storefront_sold_out", true);
            return;
        }
        updateField("storefront_sold_out", false);
        updateField("storefront_stock", next === "own" ? (lastOwn.current ?? Math.max(0, available)) : null);
    };
    const choices: { id: StoreShows; label: string }[] = [
        { id: "shelf", label: t("productEditor.stock.shelf") },
        { id: "own", label: t("productEditor.stock.own") },
        { id: "out", label: t("productEditor.stock.out") },
    ];
    const hint =
        shows === "out"
            ? t("productEditor.stock.outHint")
            : shows === "own"
              ? t("productEditor.stock.ownHint", { n: amt(formData.storefront_stock ?? 0) })
              : isNew
                ? t("productEditor.stock.shelfHintNew")
                : t("productEditor.stock.shelfHint", { n: amt(Math.max(0, available)) });

    return { stock, bySize, available, setStock, by, amt, unitWord, shows, choose, choices, hint };
}
