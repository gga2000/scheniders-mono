// =====================================================================
// Referral: why create_storefront_order refused a friend's code
// =====================================================================
// The checkout asks referral_check before the order, outside the store's
// order lock, so two first orders from one phone placed at once both passed
// it. The checkout now passes the code it priced in, and the database asks
// the same rule again under the lock (migration
// 20261130031716_storefront_order_referral_recheck). When it no longer holds
// (another order from this phone got there first), nothing is placed and the
// error carries this HINT: the shopper is told, rather than an order going
// through without the discount the form showed.
// =====================================================================

export const REFERRAL_NOT_ELIGIBLE_HINT = "REFERRAL_NOT_ELIGIBLE";

/** The shopper's line (formal Arabic, like the rest of the checkout). */
export const REFERRAL_NOT_ELIGIBLE_MESSAGE =
  "رمز الصديق يُطبَّق على أول طلب من هذا الرقم فقط، وقد سُجّل طلب آخر بنفس الرقم. احذف رمز الصديق لإكمال الطلب بدون خصم.";

/** Whether a create_storefront_order error is the referral's refusal. */
export function referralRefused(error: { hint?: string | null } | null | undefined): boolean {
  return error?.hint === REFERRAL_NOT_ELIGIBLE_HINT;
}
