import { getAvailableStock, getStockStatus, type Product } from "@/types/product";

export type StockSeverity = "critical" | "warning" | "info";
export type StockAlertProduct = Product & { available: number; daysOfSupply: number | null };

export interface StockAlertGroup {
    severity: StockSeverity;
    products: StockAlertProduct[];
}

export const STOCK_ALERT_COUNT_KEY = {
    critical: "products.alert.outOfStockCount",
    warning: "products.alert.lowStockCount",
    info: "products.alert.approachingCount",
} as const satisfies Record<StockSeverity, string>;

function estimateDaysOfSupply(available: number, product: Product): number | null {
    // Units sold in the last 30 days, per day. Lifetime sales would overstate
    // the rate for any product older than a month.
    const dailySalesRate = product.times_sold_30d && product.times_sold_30d > 0 ? product.times_sold_30d / 30 : null;
    if (!dailySalesRate) return null;
    return Math.round(available / dailySalesRate);
}

function byUrgency(a: StockAlertProduct, b: StockAlertProduct): number {
    if (a.daysOfSupply === null && b.daysOfSupply === null) return a.available - b.available;
    if (a.daysOfSupply === null) return 1;
    if (b.daysOfSupply === null) return -1;
    return a.daysOfSupply - b.daysOfSupply;
}

/** Products that are out, low or close to low, most urgent first; a group with none is left out. */
export function stockAlertGroups(products: readonly Product[]): StockAlertGroup[] {
    // Supplies and filler are not held in main stock (the list hides
    // them too), so a low count on them is not something to restock.
    const buckets: Record<StockSeverity, StockAlertProduct[]> = { critical: [], warning: [], info: [] };
    for (const product of products) {
        if (product.is_archived || product.is_supply || product.is_filler) continue;
        // Not clamped: an oversell sorts first and is named as one.
        const available = getAvailableStock(product);
        const enriched = { ...product, available, daysOfSupply: estimateDaysOfSupply(available, product) };
        const status = getStockStatus(product);
        if (status === "out_of_stock") buckets.critical.push(enriched);
        else if (status === "low_stock") buckets.warning.push(enriched);
        // Within 120% of the low-stock line: worth a look before it gets there.
        else if (available <= (product.low_stock_threshold || 5) * 1.2) buckets.info.push(enriched);
    }
    return (["critical", "warning", "info"] as const)
        .map((severity) => ({ severity, products: buckets[severity].sort(byUrgency) }))
        .filter((g) => g.products.length > 0);
}
