// =====================================================================
// Why create_storefront_order refused an offer or a code
// =====================================================================
// The database holds an offer's limits (first N orders, once per phone) and
// a code's (ended, used up, once per phone) under the store's order lock and
// answers with a HINT. Nothing is placed: the shopper is told, the offer is
// dropped from their browser, and the page shows the price that holds, so
// the next tap orders at a total they have seen.
// =====================================================================

import { COUPON_USED_BY_PHONE_HINT, COUPON_USED_UP_HINT } from "./coupon-limits";

export interface OfferRefusal {
  message: string;
  /** Offers this browser stops getting. */
  offerIds: string[];
  /** The shopper's code is taken off. */
  key: boolean;
}

export const OFFER_ENDED_MESSAGE = "العرض خلص قبل شوية ورجع السعر العادي. راجع المجموع وأكّد الطلب.";

const OFFER_USED_BY_PHONE = "هذا الرقم استفاد من العرض قبل. رجع السعر العادي، راجع المجموع وأكّد الطلب.";
const KEY_USED_BY_PHONE = "هذا الكود انستعمل قبل بهذا الرقم. رجع السعر العادي، راجع المجموع وأكّد الطلب.";
const KEY_USED_UP = "خلصت مرات استعمال هذا الكود. رجع السعر العادي، راجع المجموع وأكّد الطلب.";
const KEY_ENDED = "هذا الكود خلص. رجع السعر العادي، راجع المجموع وأكّد الطلب.";

/** `keyPriced`: the shopper's code lowered this order, so a "used" answer is
 *  about it and not about an older coupon. */
export function offerRefusal(
  error: { hint?: string | null; details?: string | null } | null | undefined,
  keyPriced: boolean,
): OfferRefusal | null {
  const offer = error?.details ? [error.details] : [];
  switch (error?.hint) {
    case "OFFER_USED_BY_PHONE":
      return { message: OFFER_USED_BY_PHONE, offerIds: offer, key: keyPriced };
    case "OFFER_USED_UP":
      return { message: OFFER_ENDED_MESSAGE, offerIds: offer, key: keyPriced };
    case "OFFER_KEY_ENDED":
      return { message: KEY_ENDED, offerIds: [], key: true };
    case COUPON_USED_BY_PHONE_HINT:
      return keyPriced ? { message: KEY_USED_BY_PHONE, offerIds: [], key: true } : null;
    case COUPON_USED_UP_HINT:
      return keyPriced ? { message: KEY_USED_UP, offerIds: [], key: true } : null;
    default:
      return null;
  }
}
