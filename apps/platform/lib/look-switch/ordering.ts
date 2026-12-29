import type { StoreConfigV2 } from "@scheniders/shared";

/** How a customer orders: from the product's own page, through the cart, or by
 *  booking a time. */
export type OrderingWay = "product" | "cart" | "booking";

/** How customers order in a store: what its product page holds. */
export function orderingOf(config: StoreConfigV2 | null): OrderingWay {
    const parts = config?.pages.find((p) => p.page_id === "product")?.sections.filter((s) => s.enabled) ?? [];
    if (parts.some((s) => s.type === "pdp_direct_order")) return "product";
    return parts.some((s) => s.type === "booking_service") ? "booking" : "cart";
}
