import type { Order } from "@/types/order";

/** The statuses merge_orders_atomic takes: the order has not left the store and is not closed. */
const MERGEABLE: ReadonlySet<Order["status"]> = new Set<Order["status"]>(["new", "contacted", "no_response", "suspended", "confirmed"]);

export type MergeBlock = "trashed" | "afterSale" | "status" | "courier";

/** Why the database would refuse to merge this order, or null when it would take it. */
export function mergeBlock(
    order: Pick<Order, "status" | "is_return" | "is_replacement" | "deleted_at" | "waseet_qr_id">,
    hasLiveParcel: boolean,
): MergeBlock | null {
    if (order.deleted_at) return "trashed";
    if (order.is_return || order.is_replacement) return "afterSale";
    if (!MERGEABLE.has(order.status)) return "status";
    if (hasLiveParcel || order.waseet_qr_id) return "courier";
    return null;
}
