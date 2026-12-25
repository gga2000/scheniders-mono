import type { Order } from "@/lib/supabase";

/**
 * Whether a status menu offers `status` for an order that sits in `current`.
 *
 * «متروكة» is what a checkout nobody finished is called. An order can leave it,
 * but nobody puts a real one there by hand: its card lost confirm and cancel,
 * and the nightly sweep threw it away after 14 days (sweep_abandoned_carts).
 */
export function offersStatus(status: Order["status"], current: Order["status"] | undefined): boolean {
    return status !== "pending_checkout" || current === "pending_checkout";
}
