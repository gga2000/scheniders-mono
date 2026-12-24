// =====================================================================
// The shop's live offers, as a section prices a basket with them
// =====================================================================
// The store page loads the shop's live offers onto the tenant
// (`live_offers`, apps/storefront lib/store-offers). A section that shows a
// delivery fee passes them to quoteDelivery / summarizeDelivery with the
// basket's lines, so free or cheaper delivery from an offer shows here
// exactly as the checkout charges it. A section that shows a total takes
// the offers' discount (`offerDiscount`) off it, the number the checkout
// takes off the order.
// =====================================================================
import {
  NO_BASKET_DISCOUNT,
  computeDeliveryFee,
  offerBasketDiscount,
  offerIsLive,
  resolveGovernorate,
  keyRule,
  offerDeliveryFee,
  type DeliveryBasket,
  type GovernorateShippingConfig,
  type LiveOffers,
  type OfferBasketDiscount,
  type OfferCartLine,
} from "@scheniders/shared";
import type { SectionTenant } from "../types";

/** Typed, so a tenant that lost `live_offers` on the way here is noticed. */
export type OfferTenant = Pick<SectionTenant, "live_offers"> | null | undefined;

/** The live offers a store page carries; null when none. */
export function liveOffersOf(tenant: OfferTenant): LiveOffers | null {
  const live = tenant?.live_offers;
  return live && (live.rules.length > 0 || live.key) ? live : null;
}

/** The offer this shopper's code or link opens, live now; null when none.
 *  While it is on, an older typed code (cart coupon) steps aside: the two
 *  never add up, here or at the checkout. */
export function codeOfferOn(tenant: OfferTenant): boolean {
  return keyRule(liveOffersOf(tenant), new Date()) !== null;
}

/** Fired on `window` when the shopper's code or offers changed on the server:
 *  the store's layout reads the page again with the prices that hold now. */
export const OFFERS_CHANGED_EVENT = "store:offers-changed";

/** Whether the checkout refused the order because an offer the page showed
 *  no longer holds (submitCheckout `offersChanged`). Asks for fresh prices. */
export function offersChanged(answer: unknown): boolean {
  if ((answer as { offersChanged?: unknown } | null)?.offersChanged !== true) return false;
  window.dispatchEvent(new Event(OFFERS_CHANGED_EVENT));
  return true;
}

/** Orders left on the offer this product shows, when the merchant shows it. */
export function offerLeft(tenant: OfferTenant, productId: string): number | null {
  const live = liveOffersOf(tenant);
  if (!live) return null;
  const lefts = live.rules.flatMap((r) => {
    if (typeof r.left !== "number" || offerIsLive(r, new Date()) !== "live") return [];
    const { scope } = r;
    const on =
      scope.kind === "store" ||
      (scope.kind === "products"
        ? scope.productIds.includes(productId)
        : live.groups.some((g) => g.id === scope.groupId && g.productIds.includes(productId)));
    return on ? [r.left] : [];
  });
  return lefts.length > 0 ? Math.min(...lefts) : null;
}

interface PricedItem {
  product_id: string;
  price: number;
  quantity: number;
  gift_wrap?: boolean;
  gift_wrap_price?: number;
}

/** The lines the shop's price offers are measured on: goods, wrap left out. */
function goodsLines(items: readonly PricedItem[]): OfferCartLine[] {
  return items.map((i) => ({
    productId: i.product_id,
    unitPrice: i.price - (i.gift_wrap === true ? Math.max(0, i.gift_wrap_price ?? 0) : 0),
    quantity: i.quantity,
  }));
}

/**
 * The offers the page counted into the total it showed, sent with the order.
 * If one of them ended or ran out meanwhile, the checkout says so instead of
 * charging more than the shopper saw.
 */
export function offersShown(
  live: LiveOffers | null,
  items: readonly PricedItem[],
  shipping: GovernorateShippingConfig | null | undefined,
  governorate: string | null | undefined,
): { offers_shown?: string[] } {
  if (!live) return {};
  const code = governorate ? (resolveGovernorate(governorate)?.code ?? null) : null;
  const now = new Date();
  const shown = new Set(offerBasketDiscount(live, goodsLines(items), code, now).parts.map((p) => p.offerId));
  if (code) {
    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const pieces = items.reduce((sum, i) => sum + i.quantity, 0);
    const lines = items.map((i) => ({ productId: i.product_id, unitPrice: i.price, quantity: i.quantity }));
    const fee = offerDeliveryFee(computeDeliveryFee(subtotal, pieces, { shipping, governorate: code }), live, lines, code, now);
    if (fee.offerId) shown.add(fee.offerId);
  }
  return shown.size > 0 ? { offers_shown: [...shown] } : {};
}

/** The `offers` part of a delivery basket for these cart lines. */
export function offerBasket(
  tenant: OfferTenant,
  items: ReadonlyArray<{ product_id: string; price: number; quantity: number }>,
): DeliveryBasket["offers"] {
  const live = liveOffersOf(tenant);
  if (!live) return null;
  return {
    live,
    lines: items.map((i) => ({ productId: i.product_id, unitPrice: i.price, quantity: i.quantity })),
    now: new Date(),
  };
}

/**
 * What the shop's conditional price offers take off these lines ("10% off
 * from 50,000"). Gift wrap is not a good the offer prices, so it comes off
 * each line first, as the checkout takes it off. `governorate` is the one
 * the shopper picked, or null before they pick one.
 */
export function offerDiscount(
  tenant: OfferTenant,
  items: readonly PricedItem[],
  governorate: string | null | undefined,
): OfferBasketDiscount {
  const live = liveOffersOf(tenant);
  if (!live) return NO_BASKET_DISCOUNT;
  return offerBasketDiscount(live, goodsLines(items), governorate ? (resolveGovernorate(governorate)?.code ?? null) : null, new Date());
}
