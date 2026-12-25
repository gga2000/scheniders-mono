import type { StockStatus } from "@/types/product";

const LABEL_KEY = {
    in_stock: "products.stock.inStock",
    low_stock: "products.stock.lowStock",
    out_of_stock: "products.stock.outOfStock",
} as const satisfies Record<StockStatus, string>;

/** The word on a stock chip. Confirmed orders beyond the shelf say so, with the count Orders shows ("−55"). */
export function stockLabelKey(status: StockStatus, quantity: number | undefined) {
    return quantity !== undefined && quantity < 0 ? "products.stock.oversold" : LABEL_KEY[status];
}
