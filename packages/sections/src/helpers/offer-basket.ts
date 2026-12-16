// =====================================================================
// The shop's live offers, as a section prices a basket with them
// =====================================================================
// The store page loads the shop's live offers onto the tenant
// (`live_offers`, apps/storefront lib/store-offers). A section that shows a
// delivery fee passes them to quoteDelivery / summarizeDelivery with the
// basket's lines, so free or cheaper delivery from an offer shows here
// exactly as the checkout charges it.
// =====================================================================
import type { DeliveryBasket, LiveOffers } from "@scheniders/shared";

/** The live offers a store page carries; null when none. */
export function liveOffersOf(tenant: unknown): LiveOffers | null {
  const live = (tenant as { live_offers?: LiveOffers | null } | null | undefined)?.live_offers;
  return live && live.rules.length > 0 ? live : null;
}

/** The `offers` part of a delivery basket for these cart lines. */
export function offerBasket(
  tenant: unknown,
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
