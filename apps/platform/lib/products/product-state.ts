import { getAvailableStock, type Product } from "@/types/product";
import { hasStockWithoutCost } from "@/lib/products/missing-cost";
import { calculateProductScore, computeDailySalesRate, type ProductScore } from "@/lib/utils/product-scoring";

/**
 * What a product needs from the merchant, in one word on its card. A healthy
 * product has none.
 */
export type ProductStateKey =
    | "belowCost"
    | "runsOut"
    | "neverSold"
    | "sleeping"
    | "noCost"
    | "fast"
    | "slow"
    | "surplus";

export interface ProductState {
    key: ProductStateKey;
    /** Days of stock left: set on `runsOut` and `surplus`. */
    days?: number;
}

/** One piece a day or more, over the last 30 days. */
const FAST_PER_DAY = 1;
/** Stock with no sale in this many days is sleeping. It is the window `times_sold_30d` counts. */
const SLEEPING_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The product's four-part score and its states, most urgent first. */
export function readProductState(
    product: Product,
    { canSeeCost }: { canSeeCost: boolean },
): { score: ProductScore; states: ProductState[] } {
    const createdAt = product.created_at || new Date().toISOString();
    const rate = computeDailySalesRate(product.times_sold_30d ?? 0);
    const score = calculateProductScore({
        id: product.id,
        price: product.price,
        cost: product.cost,
        stock_quantity: product.stock_quantity,
        reserved_quantity: product.reserved_quantity,
        low_stock_threshold: product.low_stock_threshold || 5,
        times_sold: product.times_sold || 0,
        total_revenue: product.total_revenue || 0,
        created_at: createdAt,
        daily_sales_rate: rate,
    });
    const { flags, daysOfSupply } = score;

    const states: ProductState[] = [];
    // Off sale: nothing to act on.
    if (product.is_archived) return { score, states };
    if (canSeeCost && flags.isNegativeMargin) states.push({ key: "belowCost" });

    // Until sales load (or if they fail to), every product looks unsold: say nothing about selling.
    if (product.times_sold_30d !== undefined) {
        const listedDays = (Date.now() - new Date(createdAt).getTime()) / DAY_MS;
        const isSleeping =
            rate === 0 && (product.times_sold ?? 0) > 0 && listedDays > SLEEPING_DAYS && getAvailableStock(product) > 0;

        if (flags.isUnderstocked) states.push({ key: "runsOut", days: daysOfSupply });
        if (flags.isDeadStock) states.push({ key: "neverSold" });
        else if (isSleeping) states.push({ key: "sleeping" });
    }

    if (canSeeCost && hasStockWithoutCost(product)) states.push({ key: "noCost" });

    if (rate >= FAST_PER_DAY) states.push({ key: "fast" });
    else if (flags.isSlowMover) states.push({ key: "slow" });
    // With no sales to divide by there are no days to count, and the product is new or sleeping instead.
    if (flags.isOverstocked && Number.isFinite(daysOfSupply)) states.push({ key: "surplus", days: daysOfSupply });

    return { score, states };
}
