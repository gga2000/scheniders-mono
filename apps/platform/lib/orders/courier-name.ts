import type { Order } from "@/types/order";

/** Statuses an order has once it left with a courier. */
const LEFT_WITH_COURIER: ReadonlySet<Order["status"]> = new Set<Order["status"]>(["in_transit", "delivered", "completed", "return_pending"]);

/**
 * Who the order left with through an export file, named when the merchant moved
 * it to In transit (Fermi B4). Null before it left, so an order moved back to
 * Confirmed does not still claim a courier, and for Al-Waseet by API, which has
 * its own mark.
 */
export function courierNameOf(order: Pick<Order, "courier_name" | "delivery_company" | "status">): string | null {
    if (order.delivery_company === "waseet" || !LEFT_WITH_COURIER.has(order.status)) return null;
    return order.courier_name?.trim() || null;
}
