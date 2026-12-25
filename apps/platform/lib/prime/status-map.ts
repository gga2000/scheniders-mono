/**
 * What a Prime shipment status means for our order.
 *
 * Only a plain delivery moves the order: everything else that needs a person
 * raises the order's delivery attention flag and leaves the status alone.
 *  - A return is NOT set to `rejected` here: the returns desk does that when
 *    the parcel is scanned back in, and routes the stock (process_return). A
 *    rejected order arriving at the returns desk reads as an anomaly there.
 *  - A partial delivery or a courier price change flags the order, unless it
 *    is what we asked for all along (lib/prime/delivered-amount): then the
 *    sync delivers it. The flagged ones wait on the Prime page's work list.
 */
import type { Order } from "@/types/order";
import { PRIME_RETURNING } from "@/lib/prime/chip-state";
import { PRIME_FAILED_STEPS, PRIME_RETURNING_STEPS } from "@/lib/prime/track";

export type PrimeAttentionReason =
    | "delivery_partial_delivery"
    | "delivery_price_changed"
    | "delivery_returning"
    | "delivery_attempt_failed"
    | "delivery_courier_cancelled";

export type PrimeOrderAction =
    | { kind: "deliver" }
    | { kind: "flag"; reason: PrimeAttentionReason }
    | { kind: "none" };

/** Every attention reason the Prime sync raises, so it can replace its own earlier one. */
export const PRIME_ATTENTION_REASONS: readonly PrimeAttentionReason[] = [
    "delivery_partial_delivery",
    "delivery_price_changed",
    "delivery_returning",
    "delivery_attempt_failed",
    "delivery_courier_cancelled",
];

/**
 * Prime reports CNCL for three different things, and only its step tells them
 * apart: a failed attempt the customer can still be called about, a parcel
 * already going back through the warehouse, and a real cancellation.
 */
export function primeStatusAction(status: string | null | undefined, step?: string | null): PrimeOrderAction {
    switch (status) {
        case "DELIVERED":
            return { kind: "deliver" };
        case "PART_DELIVERED":
            return { kind: "flag", reason: "delivery_partial_delivery" };
        case "DELIVERED_CHANGE_PRICE":
            return { kind: "flag", reason: "delivery_price_changed" };
        case "FAILED_DELIVER_RETURNED_TO_SENDER":
            return { kind: "flag", reason: "delivery_returning" };
        case "CNCL":
            if (step && PRIME_FAILED_STEPS.has(step)) return { kind: "flag", reason: "delivery_attempt_failed" };
            if (step && PRIME_RETURNING_STEPS.has(step)) return { kind: "flag", reason: "delivery_returning" };
            return { kind: "flag", reason: "delivery_courier_cancelled" };
        default:
            // ONWAY, POSTPONED and anything new: still with the courier.
            return { kind: "none" };
    }
}

/** Said about a parcel that was not getting to the customer: over once it is on the road again. */
export const PRIME_ROAD_REASONS: readonly PrimeAttentionReason[] = ["delivery_returning", "delivery_attempt_failed", "delivery_courier_cancelled"];

/** Whether Prime itself says the parcel is on its way to the customer. A status we do not know says nothing. */
export function primeOnTheRoad(status: string | null | undefined, step?: string | null): boolean {
    return status === "ONWAY" && !(step && (PRIME_FAILED_STEPS.has(step) || PRIME_RETURNING_STEPS.has(step)));
}

/** Statuses in which Prime delivered the parcel, in full or not. */
const DELIVERED_STATUSES: ReadonlySet<string> = new Set(["DELIVERED", "PART_DELIVERED", "DELIVERED_CHANGE_PRICE"]);

/** Prime is done with the case: it takes no parcel any more, so the order's next parcel needs a new one. */
export function primeCaseClosed(status: string | null | undefined): boolean {
    return status === "CNCL" || status === PRIME_RETURNING || (typeof status === "string" && DELIVERED_STATUSES.has(status));
}

/**
 * The status an order waits in for the desk to hand it to the courier: a
 * refund is created as return_pending, every other order (replacements too)
 * as confirmed. Taking a parcel back from Prime returns the order to it.
 */
export function primeReadyStatus(order: { is_return?: boolean | null }): "return_pending" | "confirmed" {
    return order.is_return ? "return_pending" : "confirmed";
}

/** Order statuses in which nobody expects a parcel to be on the road: the order was closed, or moved back before shipping. */
const UNWANTED_PARCEL_STATUSES: ReadonlySet<Order["status"]> = new Set(["cancelled", "rejected", "new", "contacted", "no_response", "suspended", "refund_failed", "pending_checkout"]);

/** Whether a parcel still live at Prime should be stopped, going by where its order is now. */
export function primeParcelUnwanted(order: Pick<Order, "status"> & { deleted_at?: string | null }): boolean {
    return order.deleted_at != null || UNWANTED_PARCEL_STATUSES.has(order.status);
}

/** Order statuses Prime still delivers: the only ones whose edits go to Prime. */
const EDITABLE_ORDER_STATUSES: ReadonlySet<string> = new Set(["confirmed", "in_transit"]);

/**
 * Whether staff edits of an order still reach its Prime parcel: the order is
 * open (confirmed or in transit) and Prime has not finished with the parcel
 * (delivered, coming back, cancelled). The edit queue and the edit review
 * read the same rule.
 */
export function primeTakesEdits(orderStatus: string, shipmentStatus: string | null | undefined): boolean {
    return EDITABLE_ORDER_STATUSES.has(orderStatus) && primeStatusAction(shipmentStatus).kind === "none";
}

/**
 * The order's attention reasons after a Prime flag: the new reason replaces
 * any earlier Prime reason and keeps everyone else's.
 */
export function withPrimeAttention(current: readonly string[] | null | undefined, reason: PrimeAttentionReason): string[] {
    const others = (current ?? []).filter((r) => !(PRIME_ATTENTION_REASONS as readonly string[]).includes(r));
    return [...others, reason];
}

/**
 * Raised by the link itself when Prime would not take a change staff made:
 *  - edit refused: Prime kept the old details (its step no longer allows
 *    edits, or the order now holds a value Prime cannot take). Cleared once
 *    Prime holds the order's details again, or the order closes.
 *  - cancel by hand: the order was cancelled but Prime already has the
 *    parcel. Cleared once Prime closes the case (returned, cancelled or
 *    delivered) or the order is reopened.
 */
export const PRIME_EDIT_REFUSED = "delivery_prime_edit_refused";
export const PRIME_CANCEL_BY_HAND = "delivery_prime_cancel_by_hand";

/** Prime flags that have done their job once the order is delivered or closed. */
export const PRIME_SETTLED_REASONS: readonly string[] = [...PRIME_ATTENTION_REASONS, PRIME_EDIT_REFUSED];

type AttentionPatch = { needs_attention: boolean; attention_reasons: string[] };

/** The order's attention with `reason` added; null when it already carries it. */
export function withAttention(current: readonly string[] | null | undefined, reason: string): AttentionPatch | null {
    const reasons = current ?? [];
    if (reasons.includes(reason)) return null;
    return { needs_attention: true, attention_reasons: [...reasons, reason] };
}

/** The order's attention without `drop`, everyone else's kept; null when it carried none of them. */
export function withoutAttention(current: readonly string[] | null | undefined, drop: readonly string[]): AttentionPatch | null {
    const reasons = current ?? [];
    const others = reasons.filter((r) => !drop.includes(r));
    if (others.length === reasons.length) return null;
    return { needs_attention: others.length > 0, attention_reasons: others };
}

/**
 * The order's attention after Prime delivered it, or after a person closed
 * it: earlier Prime flags (a return that was re-delivered, a refused edit)
 * are dropped, everyone else's stay. Null when the order carried no such
 * flag, so nothing needs writing.
 */
export function clearPrimeAttention(current: readonly string[] | null | undefined): AttentionPatch | null {
    return withoutAttention(current, PRIME_SETTLED_REASONS);
}
