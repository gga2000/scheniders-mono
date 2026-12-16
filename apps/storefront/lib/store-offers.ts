import { cache } from "react";
import {
  NO_LIVE_OFFERS,
  OFFER_STORE_COLUMNS,
  offerRuleFromRow,
  withOfferPrice,
  type LiveOffers,
  type OfferRow,
} from "@scheniders/shared";
import { cachedRead } from "./cached-read";
import { readStoreOffersOn } from "./offer-gate";
import { createSupabaseServiceClient, type ReadHealth } from "./supabase/server";

// =====================================================================
// The offer builder's offers on the store
// =====================================================================
// A shop's live offers (public.offers, priced by @scheniders/shared
// offer-engine) reach every page and the checkout from here, so a shopper
// pays the price they were shown:
//   - plain price offers (no condition) become the product's own price on
//     every page, the old price kept as the struck "was" price
//     (withOfferPrices, the same path a price test takes);
//   - delivery offers ride on the tenant (`live_offers`) and every delivery
//     line prices with them (quoteDelivery, the checkout's fee);
//   - a price offer with a condition (an amount, a piece count, a
//     governorate) rides there too: the cart, the order form and the
//     checkout give it as one discount row once the cart meets it
//     (offerBasketDiscount).
// Offers belong to the plans that sell offers, and the merchant's pause
// switch stops them all (lib/offer-gate).
//
// Pages read through a 60 s cache like the catalogue; the checkout reads
// fresh. A failed read shows no offer: the shopper pays the catalogue
// price, which the checkout honours too.
// =====================================================================

async function readLiveOffers(tenantId: string, health?: ReadHealth): Promise<LiveOffers> {
  const db = createSupabaseServiceClient(health);
  const [on, { data, error }] = await Promise.all([
    readStoreOffersOn(db, tenantId),
    db
      .from("offers")
      .select(OFFER_STORE_COLUMNS)
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
  ]);
  if (error) {
    console.error("[store-offers] read failed:", error.message);
    if (health) health.failed = true;
    return NO_LIVE_OFFERS;
  }
  if (!on) return NO_LIVE_OFFERS;
  const rules = ((data ?? []) as OfferRow[]).flatMap((row) => {
    const rule = offerRuleFromRow(row);
    return rule ? [rule] : [];
  });
  const groupIds = [...new Set(rules.flatMap((r) => (r.scope.kind === "group" ? [r.scope.groupId] : [])))];
  if (groupIds.length === 0) return { rules, groups: [] };
  const groupsRead = await db
    .from("product_groups")
    .select("id, product_ids")
    .eq("tenant_id", tenantId)
    .in("id", groupIds);
  if (groupsRead.error) {
    console.error("[store-offers] group read failed:", groupsRead.error.message);
    if (health) health.failed = true;
    return NO_LIVE_OFFERS;
  }
  return {
    rules,
    groups: (groupsRead.data ?? []).map((g) => ({ id: g.id, productIds: g.product_ids ?? [] })),
  };
}

/** The shop's live offers for pages: cached a minute, once per request. */
export const liveOffers = cache(
  (tenantId: string): Promise<LiveOffers> =>
    cachedRead(["store-offers", tenantId], { revalidate: 60, tags: ["store-offers", "storefront-catalog"] }, (health) =>
      readLiveOffers(tenantId, health),
    ),
);

/** The shop's live offers read fresh (the checkout charges by them). */
export function liveOffersFresh(tenantId: string): Promise<LiveOffers> {
  return readLiveOffers(tenantId);
}

/** Products at their offer price (plain price offers only). */
export async function withOfferPrices<
  P extends {
    id: string;
    price: number;
    compare_at_price?: number | null;
    variants?: Array<{ price: number; compare_at_price?: number | null }>;
    variant_summary?: Array<{ price?: number }>;
  },
>(tenantId: string, products: P[]): Promise<P[]> {
  if (products.length === 0) return products;
  const live = await liveOffers(tenantId);
  if (live.rules.length === 0) return products;
  const now = new Date();
  return products.map((p) => withOfferPrice(p, live, now));
}

/** The tenant a store page renders, with its live offers on it. */
export async function withLiveOffers<T extends { id: string } | null>(tenant: T): Promise<T> {
  if (!tenant) return tenant;
  const live = await liveOffers(tenant.id);
  return { ...tenant, live_offers: live.rules.length > 0 ? live : null };
}
