// =====================================================================
// Post-purchase offers (upsell → downsell chain)
// =====================================================================
// After the order is placed, the thank-you page may offer ONE more thing,
// from two sources: the merchant's fixed-price deals (post_purchase_offers:
// a product at a set price after an order holding a trigger product, open
// for a set number of minutes) and the order bumps the merchant already
// maintains (product_order_bumps: an add-on attached to something the
// shopper just bought, at its percentage off).
//
// Deals come first; the bump chain is ordered best-first, and declining one
// reveals the next (the "downsell"). Nothing here touches the order;
// accepting is a separate server call that re-verifies everything below,
// and allows one add-on per order.
// =====================================================================

import { applyBumpDiscount, type OrderBumpOffer } from "./order-bumps";

export interface OrderedLine {
  product_id: string;
  quantity: number;
  /** Unit price recorded on the order. A zero-price line (the free gift the
   *  checkout adds) was never bought, so it is never a parent. */
  price: number;
}

export interface PostPurchaseOffer {
  /** The product being offered. */
  product_id: string;
  /** The ordered product this offer hangs off. */
  parent_product_id: string;
  discount_percentage: number;
  headline?: string | null;
  description?: string | null;
}

/**
 * Which add-ons may be offered after this order, best discount first.
 *
 * - Only bumps whose parent is in the order.
 * - Never something already in the order — the shopper would be offered a
 *   duplicate of what they just bought.
 * - One entry per product: when two ordered parents both bump the same
 *   add-on, the better discount is the one that survives.
 */
export function eligiblePostPurchaseOffers(
  lines: readonly OrderedLine[],
  bumps: readonly OrderBumpOffer[] | null | undefined,
): PostPurchaseOffer[] {
  if (!bumps?.length || !lines.length) return [];
  const ordered = new Set(lines.map((l) => l.product_id));
  // An add-on in the order is never itself a parent. Otherwise every accepted
  // upsell would unlock the add-on's own add-ons, and "one more thing" would
  // become a chain of discounted lines.
  const addOnsInOrder = new Set(
    bumps
      .filter((b) => b.is_active !== false && ordered.has(b.product_id) && ordered.has(b.bump_product_id))
      .map((b) => b.bump_product_id),
  );
  // Parents are lines the shopper actually PAID for: a zero-price line (the
  // server-added free gift) earns no discounted add-on.
  const paid = new Set(lines.filter((l) => l.price > 0).map((l) => l.product_id));
  const parents = new Set([...paid].filter((id) => !addOnsInOrder.has(id)));

  const best = new Map<string, PostPurchaseOffer>();
  for (const b of bumps) {
    if (b.is_active === false) continue;
    if (!parents.has(b.product_id)) continue;
    if (ordered.has(b.bump_product_id)) continue;
    const pct = Math.min(100, Math.max(0, Number(b.discount_percentage) || 0));
    const existing = best.get(b.bump_product_id);
    if (existing && existing.discount_percentage >= pct) continue;
    best.set(b.bump_product_id, {
      product_id: b.bump_product_id,
      parent_product_id: b.product_id,
      discount_percentage: pct,
      headline: b.headline,
      description: b.description,
    });
  }

  // Best discount first; ties keep the merchant's display order.
  const orderOf = (productId: string) =>
    Math.min(
      ...bumps
        .filter((b) => b.bump_product_id === productId)
        .map((b) => b.display_order ?? 0),
    );
  return [...best.values()].sort(
    (a, b) =>
      b.discount_percentage - a.discount_percentage ||
      orderOf(a.product_id) - orderOf(b.product_id),
  );
}

/** Price the shopper pays for an accepted offer. */
export function postPurchasePrice(basePrice: number, offer: PostPurchaseOffer): number {
  return applyBumpDiscount(basePrice, offer.discount_percentage);
}

// =====================================================================
// Fixed-price deals (post_purchase_offers)
// =====================================================================
// A merchant-picked product at a fixed price, shown after an order that
// contains one of the trigger products. Unlike a bump it is never shown on
// the product page or in checkout: it exists only for the thank-you page,
// and only for a limited window after the order is placed.
// =====================================================================

export interface PostPurchaseDealRow {
  id: string;
  offer_product_id: string;
  /** Empty = any order with a paid line triggers the deal. */
  trigger_product_ids: readonly string[] | null;
  offer_price: number;
  window_minutes: number;
  is_active?: boolean | null;
  display_order?: number | null;
}

export interface PostPurchaseDeal {
  id: string;
  product_id: string;
  offer_price: number;
  window_minutes: number;
}

/**
 * Which fixed-price deals this order qualifies for, merchant order first.
 *
 * - Only active deals with a positive whole price.
 * - A trigger must be a line the shopper PAID for (the free gift never
 *   triggers anything).
 * - Never a product already in the order.
 * - One entry per offered product.
 */
export function eligiblePostPurchaseDeals(
  lines: readonly OrderedLine[],
  deals: readonly PostPurchaseDealRow[] | null | undefined,
): PostPurchaseDeal[] {
  if (!deals?.length || !lines.length) return [];
  const ordered = new Set(lines.map((l) => l.product_id));
  const paid = new Set(lines.filter((l) => l.price > 0).map((l) => l.product_id));
  if (paid.size === 0) return [];

  const sorted = [...deals].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  const seen = new Set<string>();
  const out: PostPurchaseDeal[] = [];
  for (const d of sorted) {
    if (d.is_active === false) continue;
    const price = Math.round(Number(d.offer_price));
    if (!Number.isFinite(price) || price <= 0) continue;
    if (ordered.has(d.offer_product_id) || seen.has(d.offer_product_id)) continue;
    const triggers = d.trigger_product_ids ?? [];
    if (triggers.length > 0 && !triggers.some((t) => paid.has(t))) continue;
    seen.add(d.offer_product_id);
    out.push({
      id: d.id,
      product_id: d.offer_product_id,
      offer_price: price,
      window_minutes: Math.min(60, Math.max(1, Math.round(Number(d.window_minutes) || 10))),
    });
  }
  return out;
}

/** When a deal shown for an order stops being accepted (ms since epoch). */
export function postPurchaseDealExpiresAt(orderCreatedAt: string | Date, windowMinutes: number): number {
  const created = typeof orderCreatedAt === "string" ? Date.parse(orderCreatedAt) : orderCreatedAt.getTime();
  return created + windowMinutes * 60_000;
}
