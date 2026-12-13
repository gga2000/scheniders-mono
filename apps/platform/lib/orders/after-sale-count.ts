import type { OrderFilters } from "@/types/order";
import { isReplacementOrder, type ChipRow } from "@/lib/orders/order-chips";

/** A return (RTN-) or replacement (RPL-) order: after-sale work, not a new sale. */
export function isAfterSaleOrder(o: Pick<ChipRow, "is_return" | "is_replacement" | "order_id">): boolean {
    return o.is_return === true || isReplacementOrder(o);
}

/**
 * Whether the list on screen is already narrowed to returns or replacements.
 * There the counts always include them: leaving them out would show 0 above
 * a list of returns.
 */
export function isAfterSaleView(filters: Pick<OrderFilters, "status" | "orderType" | "isReturn">): boolean {
    return filters.isReturn === true
        || filters.orderType === "refund"
        || filters.orderType === "replacement"
        || filters.status === "refunds"
        || filters.status === "replacements";
}
