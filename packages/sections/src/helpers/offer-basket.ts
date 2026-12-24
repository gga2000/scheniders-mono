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
  offerBasketDiscount,
  resolveGovernorate,
  type DeliveryBasket,
  type LiveOffers,
  type OfferBasketDiscount,
} from "@scheniders/shared";
import type { SectionTenant } from "../types";

/** Typed, so a tenant that lost `live_offers` on the way here is noticed. */
type OfferTenant = Pick<SectionTenant, "live_offers"> | null | undefined;

/** The live offers a store page carries; null when none. */
export function liveOffersOf(tenant: OfferTenant): LiveOffers | null {
  const live = tenant?.live_offers;
  return live && live.rules.length > 0 ? live : null;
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
  items: ReadonlyArray<{ product_id: string; price: number; quantity: number; gift_wrap?: boolean; gift_wrap_price?: number }>,
  governorate: string | null | undefined,
): OfferBasketDiscount {
  const live = liveOffersOf(tenant);
  if (!live) return NO_BASKET_DISCOUNT;
  const lines = items.map((i) => ({
    productId: i.product_id,
    unitPrice: i.price - (i.gift_wrap === true ? Math.max(0, i.gift_wrap_price ?? 0) : 0),
    quantity: i.quantity,
  }));
  return offerBasketDiscount(live, lines, governorate ? (resolveGovernorate(governorate)?.code ?? null) : null, new Date());
}
