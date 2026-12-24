import { shelfLines, type ShelfProduct } from "./stock-value";

/**
 * Whether a product has pieces on the shelf with no cost entered: the products the
 * Finances stock card counts as "without a cost" (finance_summary_core's
 * missing_cost_products).
 */
export function hasStockWithoutCost(product: ShelfProduct): boolean {
    return shelfLines(product).some((line) => line.pieces > 0 && line.cost === null);
}
