import { lineQuantityText, pricePerUnit, soldBy, type UnitLine } from "@scheniders/shared";
import { formatIQD } from "@/lib/utils";

export type ProductUnit = { sell_unit?: string | null; unit_step?: number | null };

/** The piece's price, or «12,000 د.ع / كيلو» for something sold by an amount. */
export function unitPriceText(price: number, unit: UnitLine, t: (key: string) => string): string {
    const by = soldBy(unit);
    return by ? `${formatIQD(pricePerUnit(price, by.step))} / ${t(`sellUnit.${by.unit}`)}` : formatIQD(price);
}

/** A product's count of steps as people read it («10 كغم»); undefined for a product sold by the piece. */
export function productCountText(product: ProductUnit, steps: number, lang: "ar" | "en"): string | undefined {
    const unit = { unit: product.sell_unit, unit_step: product.unit_step };
    return soldBy(unit) ? lineQuantityText({ ...unit, quantity: steps }, lang) : undefined;
}
