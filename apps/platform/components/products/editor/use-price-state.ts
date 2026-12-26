"use client";

import { pricePerUnit, productSoldBy } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { formatCount } from "@/lib/utils";

interface PriceStateInput {
    formData: ProductEditorFormData;
    profitAmount: number | null;
    /** Cost and profit are for admins only (products.manage). */
    showCost: boolean;
    /** «آخر سعر», the lowest price staff may give. */
    showFloor?: boolean;
}

/** The product's prices as the merchant reads them: of one kilo when it is sold by the kilo, where the kept price is one step's (idea 18). */
export function usePriceState({ formData, profitAmount, showCost, showFloor = false }: PriceStateInput) {
    const { t } = useLanguage();
    const by = productSoldBy(formData);
    const shown = (stepPrice: number) => (by && stepPrice > 0 ? pricePerUnit(stepPrice, by.step) : stepPrice);
    const profitShown = profitAmount === null ? null : by ? Math.round(profitAmount / by.step) : profitAmount;
    const profit =
        showCost && profitShown !== null && formData.price > 0
            ? {
                  loss: profitShown < 0,
                  text: by
                      ? t(profitShown < 0 ? "sellUnit.loss" : "sellUnit.profit", { amount: formatCount(Math.abs(profitShown)), unit: t(`sellUnit.${by.unit}`) })
                      : t(profitShown < 0 ? "productEditor.price.loss" : "productEditor.price.profit", { amount: formatCount(Math.abs(profitShown)) }),
              }
            : null;
    return {
        by,
        shown,
        before: shown(formData.compare_at_price),
        cost: showCost ? shown(formData.cost) : 0,
        floor: showFloor ? shown(formData.floor_price) : 0,
        profit,
    };
}
