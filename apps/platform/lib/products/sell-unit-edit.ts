import { amountOf, priceForStep, pricePerUnit, stepsFor, type SellUnit } from "@scheniders/shared";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";

/** The editor fields that are counted in steps when a product sells by an amount. */
export type StepFields = Pick<ProductEditorFormData, "price" | "compare_at_price" | "cost" | "floor_price" | "stock_quantity" | "low_stock_threshold" | "storefront_stock">;

export interface UnitChoice {
    unit: SellUnit | null;
    step: number | null;
}

/**
 * Switching the unit or the smallest amount keeps what the merchant reads:
 * the price of a kilo and the kilos on the shelf stay the same, only the
 * stored steps change. From the piece, the numbers already typed are read as
 * per kilo (a merchant who picks «كيلو» typed the kilo price).
 */
export function rescaleForUnit(fields: StepFields, from: UnitChoice, to: UnitChoice): StepFields {
    const fromStep = from.unit && from.step ? from.step : 1;
    const toStep = to.unit && to.step ? to.step : 1;
    if (fromStep === toStep) return fields;
    const money = (n: number) => (n > 0 ? priceForStep(pricePerUnit(n, fromStep), toStep) : n);
    const count = (n: number) => (n > 0 ? stepsFor(amountOf(n, fromStep), toStep) : n);
    return {
        price: money(fields.price),
        compare_at_price: money(fields.compare_at_price),
        cost: money(fields.cost),
        floor_price: money(fields.floor_price),
        stock_quantity: count(fields.stock_quantity),
        low_stock_threshold: count(fields.low_stock_threshold),
        storefront_stock: fields.storefront_stock == null ? null : count(fields.storefront_stock),
    };
}
