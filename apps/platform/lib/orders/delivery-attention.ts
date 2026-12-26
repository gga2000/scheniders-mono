/** What the delivery company did that a person has to look at (`orders.attention_reasons`), the one to say first leading. */
const DELIVERY_ATTENTION_REASONS = [
    "delivery_prime_cancel_by_hand",
    "delivery_prime_edit_refused",
    "delivery_price_changed",
    "delivery_force_delivered",
    "delivery_amount_mismatch",
    "delivery_phone_mismatch",
    "delivery_already_delivered",
    "delivery_wrong_status",
    "delivery_partial_delivery",
    "delivery_courier_cancelled",
    "delivery_returning",
    "delivery_attempt_failed",
] as const;

/** The words for it on an order's card, or null when delivery left nothing to look at. */
export function deliveryAttentionKey(reasons: readonly string[]): string | null {
    const known = DELIVERY_ATTENTION_REASONS.find((reason) => reasons.includes(reason));
    if (known) return `orders.card.attn.${known}`;
    return reasons.some((reason) => reason.startsWith("delivery_")) ? "orders.card.attn.deliveryReview" : null;
}
