import type { Order } from "@/types/order";

/** The status an order's main button moves it to, or null when the order waits for nothing. */
export function nextStepOf(order: Pick<Order, "status" | "is_test">, isReturn: boolean): Order["status"] | null {
    switch (order.status) {
        case "new":
            return "contacted";
        case "contacted":
        // The customer answered after all.
        case "no_response":
            return "confirmed";
        case "confirmed":
            return order.is_test ? null : "in_transit";
        case "in_transit":
            return "delivered";
        case "delivered":
            return "completed";
        case "return_pending":
            return isReturn ? "refund_delivered" : null;
        default:
            return null;
    }
}
