// =====================================================================
// What this shopper pays: test price, shop offers, delivery fee
// =====================================================================
// One set of rules for the two server paths that price a basket from the
// database: the checkout (which charges it) and the cart capture (which
// becomes an order staff may confirm). Quantity breaks are order-level and
// come after this (@scheniders/shared line-pricing).
// =====================================================================

import {
  computeDeliveryFee,
  offerDeliveryFee,
  offerShownPrice,
  type GovernorateCode,
  type GovernorateShippingConfig,
  type LiveOffers,
} from "@scheniders/shared";
import type { VisitorPrice } from "@/lib/price-tests";

/** The plain price offer on one piece: its id and the IQD it took off. */
export interface PlainOfferHit {
  offerId: string;
  perUnit: number;
}

/** A price at the shop's plain price offers (no condition), and the offer
 *  that set it. */
function plainOffer(
  productId: string,
  price: number,
  offers: LiveOffers,
  now: Date,
): { price: number; hit: PlainOfferHit | null } {
  const shown = offerShownPrice(productId, price, offers.rules, offers.groups, now);
  return shown.offerId && shown.unitPrice < price
    ? { price: shown.unitPrice, hit: { offerId: shown.offerId, perUnit: price - shown.unitPrice } }
    : { price, hit: null };
}

/** The product as this shopper sees it. Under a running price test it sells
 *  at their arm's price, the one every page showed them (lib/price-tests),
 *  in place of its catalogue price; then the shop's plain price offers come
 *  off, in the order the pages apply them (lib/queries withShopperPrices). */
export function shopperProduct<P extends { id: string; price: number; website_price: number | null }>(
  product: P,
  testPrices: ReadonlyMap<string, VisitorPrice>,
  offers: LiveOffers,
  now: Date,
): { product: P; hit: PlainOfferHit | null } {
  const test = testPrices.get(product.id);
  const shown = test ? test.arm.price : Number(product.website_price ?? product.price) || 0;
  const offered = plainOffer(product.id, shown, offers, now);
  return {
    product: test || offered.price < shown ? { ...product, price: offered.price, website_price: null } : product,
    hit: offered.hit,
  };
}

/** The variant as this shopper sees it. One with its own price takes the
 *  shop's plain price offers too, as the product page priced it; one without
 *  sells at the product's price, offer already in (`hit` undefined). */
export function shopperVariant<V extends { product_id: string; price: number | null }>(
  variant: V,
  offers: LiveOffers,
  now: Date,
): { variant: V; hit: PlainOfferHit | null | undefined } {
  if (variant.price == null) return { variant, hit: undefined };
  const own = Number(variant.price);
  const offered = plainOffer(variant.product_id, own, offers, now);
  return { variant: offered.price < own ? { ...variant, price: offered.price } : variant, hit: offered.hit };
}

export interface PaidLine {
  productId: string;
  unitPrice: number;
  quantity: number;
}

/** The delivery fee for a basket to one governorate: the shop's rate (the
 *  legacy flat fee when it set none), then its delivery offers, measured on
 *  the lines at the price the shopper pays. The rule every page quotes. */
export function basketDeliveryFee(
  lines: readonly PaidLine[],
  shipping: GovernorateShippingConfig | null | undefined,
  governorate: GovernorateCode,
  offers: LiveOffers,
  now: Date,
): { base: number; fee: number; offerId: string | null } {
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const base = computeDeliveryFee(subtotal, count, { shipping, governorate });
  const offered = offerDeliveryFee(base, offers, lines, governorate, now);
  return { base, fee: offered.fee, offerId: offered.offerId };
}
