// =====================================================================
// The cart page's bill
// =====================================================================
// Which figures the cart page shows, and which of them the shopper's own code
// lowered. No governorate is chosen on this page, so an offer for some
// governorates only shows at the checkout, and the delivery is the fee every
// governorate pays for this basket, «مجاني» only when every one is free; else
// the range they span, and the total is before delivery. The checkout prices
// the chosen governorate by the same rule (quoteDelivery).
// =====================================================================
import {
  computeBundleDiscounts,
  computeDiscount,
  quoteDelivery,
  stackDiscounts,
  type CartItem,
  type DeliveryBasket,
  type DeliveryQuote,
  type DiscountCode,
  type OfferKey,
  type StoreConfigV2,
} from "@scheniders/shared";
import { offerBasket, offerDiscount, type OfferTenant } from "./offer-basket";

/** The rows a code can lower. */
export type CodeRow = "coupon" | "offer" | "delivery";

export interface CartBill {
  subtotal: number;
  delivery: DeliveryQuote;
  /** What the shop's offers take off. */
  offer: number;
  /** What the shopper's coupon takes off: a preview, the server prices it again. */
  coupon: number;
  /** What goods bought together take off: a preview, too. */
  bundle: number;
  total: number;
  /** The row the shopper's own code lowers; null while it lowers none. */
  codeRow: CodeRow | null;
}

export function cartBill({
  tenant,
  commerce,
  items,
  coupon,
  key,
}: {
  tenant: OfferTenant;
  commerce: StoreConfigV2["commerce"];
  items: CartItem[];
  coupon: DiscountCode | null;
  key: OfferKey | null;
}): CartBill & { basket: DeliveryBasket } {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const basket: DeliveryBasket = { subtotalIqd: subtotal, itemCount: items.length, offers: offerBasket(tenant, items) };
  const delivery = quoteDelivery(commerce, basket, null);
  const offers = offerDiscount(tenant, items, null);
  // Stacked as the checkout stacks them: offer, coupon, bundle.
  const [offer, couponOff, bundle] = stackDiscounts(subtotal, [
    offers.amount,
    computeDiscount(subtotal, coupon?.code, coupon ? [coupon] : null)?.amount_iqd ?? 0,
    computeBundleDiscounts(items, commerce?.bundles).total_amount_iqd,
  ]).applied;

  const lowersDelivery = () => {
    if (!basket.offers?.live) return false;
    const without = quoteDelivery(commerce, { ...basket, offers: { ...basket.offers, live: { ...basket.offers.live, key: null } } }, null);
    return fees(delivery) < fees(without);
  };
  const codeRow: CodeRow | null =
    couponOff > 0
      ? "coupon"
      : !key?.rule
        ? null
        : offer > 0 && offers.parts.some((part) => part.offerId === key.rule?.id)
          ? "offer"
          : lowersDelivery()
            ? "delivery"
            : null;

  return {
    subtotal,
    delivery,
    offer,
    coupon: couponOff,
    bundle,
    total: subtotal - offer - couponOff - bundle + (delivery.known ? delivery.fee_iqd : 0),
    codeRow,
    basket,
  };
}

/** Only to compare two quotes of one basket. */
const fees = (quote: DeliveryQuote): number => (quote.known ? 2 * quote.fee_iqd : quote.range.min + quote.range.max);
