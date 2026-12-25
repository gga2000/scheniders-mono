"use client";

import { lineQuantityText, pricePerUnit, soldBy, type UnitLine } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { formatIQD } from "@/lib/utils";

type Line = UnitLine & { quantity: number; price?: number | null };
export type ProductUnit = { sell_unit?: string | null; unit_step?: number | null };

/**
 * How amounts and prices read (many-item board, idea 18): «×3» and the piece
 * price, or «1.5 كغم» and «12,000 د.ع / كيلو» for something sold by an
 * amount. Quantities stay whole steps underneath.
 */
export function useLineAmount() {
    const { t, language } = useLanguage();
    const lang = language === "ar" ? "ar" : "en";
    const priceText = (price: number, unit: UnitLine) => {
        const by = soldBy(unit);
        return by ? `${formatIQD(pricePerUnit(price, by.step))} / ${t(`sellUnit.${by.unit}`)}` : formatIQD(price);
    };
    return {
        /** «×3» or «1.5 كغم». */
        qty: (line: Line) => lineQuantityText(line, lang),
        /** Just the amount for a stepper: «3» or «1.5 كغم». */
        stepper: (line: Line) => (soldBy(line) ? lineQuantityText(line, lang) : String(line.quantity)),
        /** The line's unit price: the piece's, or «12,000 د.ع / كيلو». */
        price: (line: Line) => priceText(Number(line.price) || 0, line),
        isAmount: (line: Line) => soldBy(line) !== null,
        /** A product's count of steps as people read it («10 كغم»); undefined for a product sold by the piece. */
        productCount: (product: ProductUnit, steps: number): string | undefined => {
            const unit = { unit: product.sell_unit, unit_step: product.unit_step };
            return soldBy(unit) ? lineQuantityText({ ...unit, quantity: steps }, lang) : undefined;
        },
        /** A product's selling price: the piece's, or «12,000 د.ع / كيلو». */
        productPrice: (product: ProductUnit & { price: number }) => priceText(product.price, { unit: product.sell_unit, unit_step: product.unit_step }),
    };
}
