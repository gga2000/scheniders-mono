"use client";

import { lineQuantityText, soldBy, type UnitLine } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { productCountText, unitPriceText, type ProductUnit } from "@/lib/products/unit-text";

type Line = UnitLine & { quantity: number; price?: number | null };
export type { ProductUnit };

/**
 * How amounts and prices read (many-item board, idea 18): «×3» and the piece
 * price, or «1.5 كغم» and «12,000 د.ع / كيلو» for something sold by an
 * amount. Quantities stay whole steps underneath.
 */
export function useLineAmount() {
    const { t, language } = useLanguage();
    const lang = language === "ar" ? "ar" : "en";
    const priceText = (price: number, unit: UnitLine) => unitPriceText(price, unit, t);
    return {
        /** «×3» or «1.5 كغم». */
        qty: (line: Line) => lineQuantityText(line, lang),
        /** Just the amount for a stepper: «3» or «1.5 كغم». */
        stepper: (line: Line) => (soldBy(line) ? lineQuantityText(line, lang) : String(line.quantity)),
        /** The line's unit price: the piece's, or «12,000 د.ع / كيلو». */
        price: (line: Line) => priceText(Number(line.price) || 0, line),
        isAmount: (line: Line) => soldBy(line) !== null,
        /** A product's count of steps as people read it («10 كغم»); undefined for a product sold by the piece. */
        productCount: (product: ProductUnit, steps: number) => productCountText(product, steps, lang),
        /** A product's selling price: the piece's, or «12,000 د.ع / كيلو». */
        productPrice: (product: ProductUnit & { price: number }) => priceText(product.price, { unit: product.sell_unit, unit_step: product.unit_step }),
    };
}
