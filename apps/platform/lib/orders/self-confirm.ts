import { selfConfirmTrust, type SelfConfirmTrust } from "@scheniders/shared/order-page";
import type { Order } from "@/types/order";

/** How much a shopper's own confirmation is worth on this order. An order read
 *  without its customer's record counts as a new number: it gets the call. */
export function orderSelfConfirm(order: Pick<Order, "self_confirmed_at" | "needs_attention" | "risk_data">): SelfConfirmTrust | null {
    if (!order.self_confirmed_at) return null;
    const risk = order.risk_data;
    return selfConfirmTrust({
        flagged: Boolean(order.needs_attention) || !risk || risk.isBlacklisted || risk.level !== "low",
        delivered: risk?.historicalData.deliveredCount ?? 0,
    });
}
