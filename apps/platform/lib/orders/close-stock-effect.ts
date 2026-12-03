import type { Order, OrderStatus } from "@/types/order";

/**
 * Which stock bucket an order status holds, the same rule as the database's
 * `public.inv_phase`: a confirmed order holds pieces back (reserved), an order
 * the courier has or delivered has taken them off the shelf (fulfilled), and
 * every other status holds nothing. The trigger `trg_inv_order_changed` moves
 * stock by this rule whoever changes the status, so the cancel and reject
 * dialogs can say what closing an order will do before anyone confirms it.
 */
export function stockPhase(status: OrderStatus): "RESERVED" | "FULFILLED" | "CLOSED" {
    if (status === "confirmed") return "RESERVED";
    if (status === "in_transit" || status === "delivered" || status === "completed") return "FULFILLED";
    return "CLOSED";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CloseStockEffect =
    /** Nothing moves: the order held no stock, or none of its lines is a stocked product. */
    | { kind: "none"; why: "not_held" | "not_linked" }
    /** Reserved pieces become free to sell again. */
    | { kind: "release"; pieces: number }
    /** Pieces taken off the shelf go back onto it. */
    | { kind: "restock"; pieces: number };

type ClosingOrder = Pick<Order, "status" | "items" | "is_return" | "guide_practice">;

/**
 * What cancelling or rejecting `order` does to stock. Mirrors `inv_apply`:
 * only lines that carry a product or variant id move, a quantity of zero or
 * less is skipped, refund orders and guide practice orders never move stock.
 */
export function closeStockEffect(order: ClosingOrder): CloseStockEffect {
    const phase = stockPhase(order.status);
    if (phase === "CLOSED" || order.is_return || order.guide_practice) {
        return { kind: "none", why: "not_held" };
    }
    let pieces = 0;
    for (const item of order.items ?? []) {
        const qty = Math.round(Number(item.quantity) || 0);
        if (qty <= 0) continue;
        const linked = UUID.test(item.variant_id ?? "") || UUID.test(item.product_id ?? "");
        if (linked) pieces += qty;
    }
    if (pieces === 0) return { kind: "none", why: "not_linked" };
    return phase === "RESERVED" ? { kind: "release", pieces } : { kind: "restock", pieces };
}
