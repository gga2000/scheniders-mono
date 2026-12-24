/**
 * The one list of order statuses and how each is written, in English and
 * Arabic. The merchant app (apps/platform/lib/order-status-labels.ts) and the
 * staff console (its shop page and All orders) both read it, so a new status
 * or a changed word is typed here once. A refund order's own words are in
 * ./refund-words.
 *
 * The staff console typed its own copies of this list until 24 Dec 2026, and
 * neither copy had every status: the missing ones showed their raw code. A
 * screen that writes a status differently on purpose now names only that word,
 * beside its own code, and reads the rest from here.
 */
export const ORDER_STATUSES = [
  "new",
  "contacted",
  "confirmed",
  "cancelled",
  "in_transit",
  "rejected",
  "delivered",
  "completed",
  "no_response",
  "return_pending",
  "suspended",
  "pending_checkout",
  "refund_delivered",
  "refund_failed",
] as const;

export type OrderStatusKey = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_WORDS: Readonly<Record<"en" | "ar", Readonly<Record<OrderStatusKey, string>>>> = {
  en: {
    new: "New",
    contacted: "Contacted",
    confirmed: "Confirmed",
    cancelled: "Canceled",
    in_transit: "In transit",
    rejected: "Rejected",
    delivered: "Delivered",
    completed: "Completed",
    no_response: "No response",
    return_pending: "Return pending",
    suspended: "Suspended",
    // `pending_checkout` is an abandoned cart, not a checkout in progress:
    // one of two older English spellings said the opposite of the other.
    pending_checkout: "Abandoned",
    refund_delivered: "Refund delivered",
    refund_failed: "Refund failed",
  },
  ar: {
    new: "جديد",
    contacted: "تم الاتصال",
    confirmed: "مؤكد",
    cancelled: "ملغي",
    in_transit: "قيد التوصيل",
    rejected: "مرفوض",
    delivered: "تم التوصيل",
    completed: "مكتمل",
    no_response: "لم يرد",
    return_pending: "قيد الاسترجاع",
    suspended: "معلق",
    pending_checkout: "متروكة",
    refund_delivered: "تم الاسترجاع",
    refund_failed: "فشل الاسترجاع",
  },
};

/** True for a status the list above names. */
export function isOrderStatus(status: string): status is OrderStatusKey {
  return Object.hasOwn(ORDER_STATUS_WORDS.en, status);
}
