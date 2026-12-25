// =====================================================================
// What a basket comes to
// =====================================================================
// The cart and the shared basket's page show the total the checkout will
// charge: the goods, then the shop's offer, the shopper's code and the bundles
// stacked in the checkout's order, then the delivery. A preview: the server
// works the amounts out again.
// =====================================================================

import {
  computeBundleDiscounts,
  computeDiscount,
  quoteDelivery,
  stackDiscounts,
  type DeliveryBasket,
  type DeliveryQuote,
  type DiscountCode,
  type GovernorateCode,
} from "@scheniders/shared";
import type { SectionTenant } from "../types";
import { codeOfferOn, offerBasket, offerDiscount } from "./offer-basket";

export interface BasketTotals {
  subtotal: number;
  /** What the delivery is worked out from. */
  basket: DeliveryBasket;
  /** Without a governorate, the fee only when every governorate pays the same. */
  delivery: DeliveryQuote;
  /** What the shop's offer takes off ("10% off from 50,000"). */
  offer: number;
  /** What the code and the bundles take off. */
  discount: number;
  /** The code, when it takes something off. */
  code: string | null;
  /** What the shop's sorry credit takes off, last. */
  credit: number;
  /** The delivery is in it once it is known. */
  total: number;
}

export function basketTotals(
  tenant: Pick<SectionTenant, "store_config_v2" | "live_offers">,
  items: ReadonlyArray<{ product_id: string; price: number; quantity: number; gift_wrap?: boolean; gift_wrap_price?: number }>,
  storedCoupon: DiscountCode | null,
  governorate: GovernorateCode | null,
  /** The sorry credit that waits on the shopper's number (use-sorry-credit). */
  waiting = 0,
): BasketTotals {
  const commerce = tenant.store_config_v2?.commerce;
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const basket = { subtotalIqd: subtotal, itemCount: items.length, offers: offerBasket(tenant, items) };
  const delivery = quoteDelivery(commerce, basket, governorate);
  // While the offer the shopper's own code opens is on, an older typed code
  // steps aside: the two never add up, and the checkout holds the same rule.
  const coupon = codeOfferOn(tenant) ? null : storedCoupon;
  const coded = computeDiscount(subtotal, coupon?.code, coupon ? [coupon] : null);
  const [offer, code, bundles, credit] = stackDiscounts(subtotal, [
    offerDiscount(tenant, items, governorate).amount,
    coded?.amount_iqd ?? 0,
    computeBundleDiscounts(items, commerce?.bundles).total_amount_iqd,
    waiting,
  ]).applied;
  const discount = code + bundles;
  const total = subtotal - offer - discount - credit + (delivery.known ? delivery.fee_iqd : 0);
  return { subtotal, basket, delivery, offer, discount, code: coded?.code ?? null, credit, total };
}
