import { cache } from "react";
import {
  NO_LIVE_OFFERS,
  OFFER_STORE_COLUMNS,
  offerRuleFromRow,
  withOfferPrice,
  type LiveOffers,
} from "@scheniders/shared";
import { cachedRead } from "./cached-read";
import { readStoreOffersOn, storeOffersOn } from "./offer-gate";
import { offerKeyForPages, readOfferKey, visitorOffers, type VisitorOffers } from "./offer-key";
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
//     (offerBasketDiscount);
//   - an offer only a code or a link opens is never read here: it rides as
//     `key` for the one shopper who came with it (lib/offer-key).
// Offers belong to the plans that sell offers, and the merchant's pause
// switch stops them all (lib/offer-gate).
//
// Pages read through a 60 s cache like the catalogue; the checkout reads
// fresh. A failed read shows no offer: the shopper pays the catalogue
// price, which the checkout honours too.
// =====================================================================

async function readLiveOffers(tenantId: string, health?: ReadHealth): Promise<LiveOffers> {
  const db = createSupabaseServiceClient(health);
  const [on, { data, error }, codes] = await Promise.all([
    readStoreOffersOn(db, tenantId),
    db
      .from("offers")
      .select(OFFER_STORE_COLUMNS)
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .eq("access", "auto")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    db
      .from("offer_codes")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("kind", "code")
      .eq("is_active", true)
      .not("offer_id", "is", null)
      .limit(1),
  ]);
  if (error) {
    console.error("[store-offers] read failed:", error.message);
    if (health) health.failed = true;
    return NO_LIVE_OFFERS;
  }
  if (!on) return NO_LIVE_OFFERS;
  // Only whether to offer a place to type a code; never worth an offer.
  if (codes.error) console.error("[store-offers] codes read failed:", codes.error.message);
  const takesCodes = (codes.data ?? []).length > 0;
  const rows = data ?? [];
  // "The first 100 orders": how many places each limited offer still has. A
  // full offer is no longer shown; the checkout holds the limit itself under
  // the order lock (create_storefront_order).
  const left = new Map<string, number>();
  if (rows.some((row) => row.max_orders !== null)) {
    const room = await db.rpc("offers_left", { _tenant_id: tenantId });
    if (room.error) {
      console.error("[store-offers] places left read failed:", room.error.message);
      if (health) health.failed = true;
      return NO_LIVE_OFFERS;
    }
    for (const r of room.data ?? []) left.set(r.offer_id, r.orders_left);
  }
  const rules = rows.flatMap((row) => {
    const rule = offerRuleFromRow(row);
    const places = left.get(row.id);
    if (!rule || (places !== undefined && places <= 0)) return [];
    return [places !== undefined && row.show_left ? { ...rule, left: places } : rule];
  });
  const groupIds = [...new Set(rules.flatMap((r) => (r.scope.kind === "group" ? [r.scope.groupId] : [])))];
  if (groupIds.length === 0) return { rules, groups: [], takesCodes };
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
    takesCodes,
    groups: (groupsRead.data ?? []).map((g) => ({ id: g.id, productIds: g.product_ids ?? [] })),
  };
}

const without = (live: LiveOffers, off: ReadonlySet<string>): LiveOffers =>
  off.size === 0 ? live : { ...live, rules: live.rules.filter((r) => !off.has(r.id)) };

/** The shop's live offers for pages: cached a minute, once per request. */
export const liveOffers = cache(
  (tenantId: string): Promise<LiveOffers> =>
    cachedRead(["store-offers", tenantId], { revalidate: 60, tags: ["store-offers", "storefront-catalog"] }, (health) =>
      readLiveOffers(tenantId, health),
    ),
);

/** The offers every shopper sees, minus the ones this browser had refused. */
export async function shopperOffers(tenantId: string): Promise<LiveOffers> {
  const [live, visitor] = await Promise.all([liveOffers(tenantId), visitorOffers(tenantId)]);
  return without(live, visitor.off);
}

/** This shopper's offers read fresh, their code included (the checkout
 *  charges by them). */
export async function liveOffersFresh(tenantId: string, visitor: VisitorOffers): Promise<LiveOffers> {
  const db = createSupabaseServiceClient();
  const [live, on, answer] = await Promise.all([
    readLiveOffers(tenantId),
    visitor.code ? readStoreOffersOn(db, tenantId) : false,
    visitor.code ? readOfferKey(db, tenantId, visitor.code) : null,
  ]);
  const key = answer?.key ?? null;
  return { ...without(live, visitor.off), key: on ? key : key?.partnerName ? { ...key, rule: null } : null };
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
  const live = await shopperOffers(tenantId);
  if (live.rules.length === 0) return products;
  const now = new Date();
  return products.map((p) => withOfferPrice(p, live, now));
}

/** The tenant a store page renders, with this shopper's live offers on it:
 *  the shop's own, and the one the code or link they came with opens. */
export async function withLiveOffers<T extends { id: string } | null>(tenant: T): Promise<T> {
  if (!tenant) return tenant;
  const [live, visitor] = await Promise.all([shopperOffers(tenant.id), visitorOffers(tenant.id)]);
  const [answer, on] = visitor.code
    ? await Promise.all([offerKeyForPages(tenant.id, visitor.code), storeOffersOn(tenant.id)])
    : [null, false];
  const key = on ? (answer?.key ?? null) : null;
  const endedCode = on && answer && !answer.key ? answer.code : null;
  const any = live.rules.length > 0 || live.takesCodes === true || key !== null || endedCode !== null;
  return { ...tenant, live_offers: any ? { ...live, key, endedCode } : null };
}
