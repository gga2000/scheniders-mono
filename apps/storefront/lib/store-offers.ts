import { cache } from "react";
import {
  NO_LIVE_OFFERS,
  OFFER_STORE_COLUMNS,
  offerRuleFromRow,
  withOfferPrice,
  type LiveOffers,
} from "@scheniders/shared";
import { cachedRead } from "./cached-read";
import { isLookShopId } from "./look-shops/look-shop";
import { readStoreOffersOnStrict, storeOffersOn } from "./offer-gate";
import { offerKeyForPages, readOfferKey, visitorOffers, type VisitorOffers } from "./offer-key";
import { createSupabaseServiceClient, type ReadHealth } from "./supabase/server";
import { DbReadError } from "./transient-db-error";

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
// Pages read through a 60 s cache like the catalogue. A failed read there
// shows no offer. The checkout and the cart capture read fresh, and a failed
// read throws: pricing the order without the offer the page showed would
// charge more than the shopper agreed to.
// =====================================================================

/** Throws DbReadError when any of the reads did not complete. */
async function readLiveOffers(tenantId: string, health?: ReadHealth): Promise<LiveOffers> {
  const db = createSupabaseServiceClient(health);
  const [on, { data, error }, codes] = await Promise.all([
    readStoreOffersOnStrict(db, tenantId),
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
  if (error) throw new DbReadError(`store offers read failed: ${error.message}`, error.code ?? null);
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
    if (room.error) throw new DbReadError(`offer places left read failed: ${room.error.message}`, room.error.code ?? null);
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
    throw new DbReadError(`store offer groups read failed: ${groupsRead.error.message}`, groupsRead.error.code ?? null);
  }
  return {
    rules,
    takesCodes,
    groups: (groupsRead.data ?? []).map((g) => ({ id: g.id, productIds: g.product_ids ?? [] })),
  };
}

const without = (live: LiveOffers, off: ReadonlySet<string>): LiveOffers =>
  off.size === 0 ? live : { ...live, rules: live.rules.filter((r) => !off.has(r.id)) };

/** For pages: a failed read is logged, kept out of the cache, and shows no
 *  offer. */
async function liveOffersOrNone(tenantId: string, health: ReadHealth): Promise<LiveOffers> {
  try {
    return await readLiveOffers(tenantId, health);
  } catch (e) {
    if (!(e instanceof DbReadError)) throw e;
    console.error("[store-offers]", e.message);
    health.failed = true;
    return NO_LIVE_OFFERS;
  }
}

/** The shop's live offers for pages: cached a minute, once per request. A
 *  preview shop (lib/look-shops) runs none. */
export const liveOffers = cache(
  async (tenantId: string): Promise<LiveOffers> =>
    isLookShopId(tenantId)
      ? NO_LIVE_OFFERS
      : cachedRead(["store-offers", tenantId], { revalidate: 60, tags: ["store-offers", "storefront-catalog"] }, (health) =>
          liveOffersOrNone(tenantId, health),
        ),
);

/** The offers every shopper sees, minus the ones this browser had refused. */
export async function shopperOffers(tenantId: string): Promise<LiveOffers> {
  const [live, visitor] = await Promise.all([liveOffers(tenantId), visitorOffers(tenantId)]);
  return without(live, visitor.off);
}

/** This shopper's offers read fresh, their code included (the checkout
 *  charges by them). Throws DbReadError when they could not be read. */
export async function liveOffersFresh(tenantId: string, visitor: VisitorOffers): Promise<LiveOffers> {
  const db = createSupabaseServiceClient();
  const health: ReadHealth = { failed: false };
  const [live, on, answer] = await Promise.all([
    readLiveOffers(tenantId),
    visitor.code ? readStoreOffersOnStrict(db, tenantId) : false,
    visitor.code ? readOfferKey(db, tenantId, visitor.code, health) : null,
  ]);
  if (health.failed) throw new DbReadError("offer code read failed", null);
  const key = answer?.key ?? null;
  return { ...without(live, visitor.off), key: on ? key : key?.partnerName ? { ...key, rule: null } : null };
}

/** An older typed code (coupon) and the offer a code opens never add up: the
 *  page sends a coupon only when no such offer was on it, so the coupon wins
 *  and the code only marks who sent the shopper. */
export function withCoupon(live: LiveOffers, couponCode: string | undefined): LiveOffers {
  return couponCode && live.key ? { ...live, key: { ...live.key, rule: null } } : live;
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
  const any = live.rules.length > 0 || live.takesCodes === true || key !== null;
  return { ...tenant, live_offers: any ? { ...live, key } : null };
}
