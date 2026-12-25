/**
 * A customer's WhatsApp button that the order cannot simply follow, so a person
 * has to look: the reason is stamped on `orders.attention_reasons` by the reply
 * webhooks (lib/interakt-reply) and named on the card. The order itself stays
 * as staff left it.
 */

export const CUSTOMER_REPLY_REASONS = [
    /** Pressed cancel after the order was confirmed, shipped, parked or given up on. */
    "reply_wants_cancel",
    /** Pressed confirm after the order was given up on, parked or cancelled. */
    "reply_wants_confirm",
    /** Accepted the discount, but the price we promised no longer fits the order (or could not be read). */
    "reply_discount_check",
    /** Said yes to a message sent before staff raised the price: they agreed to less than the courier will ask. */
    "reply_old_price",
    /** Pressed "deliver it again" on the failed-delivery notice. */
    "reply_deliver_again",
    /** Wrote something, or pressed a button that is neither yes nor no: someone has to read it. Dropped when staff move the order. */
    "reply_wrote",
    /** Wrote the right address through the link staff sent. Dropped when the parcel is sent again. */
    "reply_new_address",
] as const;

export type CustomerReplyReason = (typeof CUSTOMER_REPLY_REASONS)[number];

/** While each reason still needs someone; once the order moves past these, the card stops saying it. */
const OPEN_WHILE: Record<CustomerReplyReason, readonly string[]> = {
    reply_wants_cancel: ["confirmed", "in_transit", "no_response", "suspended"],
    reply_wants_confirm: ["no_response", "cancelled", "suspended"],
    reply_discount_check: ["confirmed", "in_transit"],
    reply_old_price: ["confirmed"],
    reply_deliver_again: ["in_transit", "return_pending", "rejected"],
    reply_wrote: ["new", "contacted", "no_response", "confirmed", "in_transit", "suspended", "return_pending"],
    reply_new_address: ["confirmed", "in_transit", "return_pending"],
};

/** Whether a reason is worth raising (or still showing) on an order in this status. */
export function replyReasonOpen(reason: CustomerReplyReason, status: string | null | undefined): boolean {
    return OPEN_WHILE[reason].includes(status ?? "");
}

/** The reason a confirm or cancel press contradicts where the order stands, or null when it does not. */
export function contradictingReply(action: "confirmed" | "cancelled", status: string | null | undefined): CustomerReplyReason | null {
    const reason = action === "cancelled" ? "reply_wants_cancel" : "reply_wants_confirm";
    return replyReasonOpen(reason, status) ? reason : null;
}

/** The older answer a newer one takes back: the customer's last word is the one that counts. */
export function takenBackBy(action: "confirmed" | "cancelled"): CustomerReplyReason {
    return action === "confirmed" ? "reply_wants_cancel" : "reply_wants_confirm";
}

/** Whether the order already stands where the customer's answer wants it. */
export function replyAgrees(action: "confirmed" | "cancelled", status: string | null | undefined): boolean {
    const there = action === "confirmed" ? ["confirmed", "in_transit", "delivered", "completed"] : ["cancelled", "rejected"];
    return there.includes(status ?? "");
}

/** What the card says now: the reasons on the order that its status has not settled yet. */
export function openReplyReasons(order: {
    needs_attention?: boolean | null;
    attention_reasons?: readonly string[] | null;
    status?: string | null;
}): CustomerReplyReason[] {
    if (!order.needs_attention) return [];
    return CUSTOMER_REPLY_REASONS.filter((r) => order.attention_reasons?.includes(r) && replyReasonOpen(r, order.status));
}
