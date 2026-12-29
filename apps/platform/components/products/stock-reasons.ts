/** Why a count changed, as the stock history keeps it. */
export const STOCK_REASONS = [
    { value: "received", labelKey: "products.stockAdjust.received" },
    { value: "sold", labelKey: "products.stockAdjust.sold" },
    { value: "damaged", labelKey: "products.stockAdjust.damaged" },
    { value: "count", labelKey: "products.stockAdjust.count" },
    { value: "other", labelKey: "products.stockAdjust.other" },
] as const;
