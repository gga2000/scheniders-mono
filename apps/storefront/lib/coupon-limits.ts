// =====================================================================
// Discount code use limits: why create_storefront_order refused a coupon
// =====================================================================
// The database counts a code's uses and refuses the order, under the store's
// order lock, when the buyer's phone already used a once-per-phone code or
// the code has no uses left (migration 20261129211435_coupon_use_limits). It
// says which with the error's HINT. Nothing is placed: the shopper is told
// plainly, and removes the code to order at the full price, rather than an
// order going through without the discount the cart showed.
// =====================================================================

export const COUPON_USED_BY_PHONE_HINT = "COUPON_USED_BY_PHONE";
export const COUPON_USED_UP_HINT = "COUPON_USED_UP";

export type CouponRefusalReason = "used_by_phone" | "used_up";

export interface CouponRefusal {
  reason: CouponRefusalReason;
  /** The shopper's line, in the short Iraqi shopper voice of the rest of the checkout. */
  message: string;
}

const MESSAGES: Record<CouponRefusalReason, string> = {
  used_by_phone:
    "هذا الكود انستعمل قبل بهذا الرقم. شيل الكود من السلة حتى تكمل الطلب بدون خصم.",
  used_up:
    "خلصت مرات استعمال هذا الكود. شيل الكود من السلة حتى تكمل الطلب بدون خصم.",
};

/** The refusal a create_storefront_order error carries, or null when the
 *  error is not a coupon limit. */
export function couponLimitRefusal(
  error: { hint?: string | null } | null | undefined,
): CouponRefusal | null {
  const reason: CouponRefusalReason | null =
    error?.hint === COUPON_USED_BY_PHONE_HINT
      ? "used_by_phone"
      : error?.hint === COUPON_USED_UP_HINT
        ? "used_up"
        : null;
  return reason ? { reason, message: MESSAGES[reason] } : null;
}
