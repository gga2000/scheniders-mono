// =====================================================================
// Post-purchase deals: which ones an order can actually be offered
// =====================================================================
// One answer for three readers: the checkout (does the thank-you page open on
// a deal, and how long the WhatsApp confirmation waits), and the upsell route
// (what the deal page shows, and what a yes may add). Eligibility alone
// (packages/shared eligiblePostPurchaseDeals: a trigger product in the order,
// the offer product not in it) is not enough: the offer product must also be
// sellable as one variant-less unit, in stock, and the fixed price must be
// below what anyone pays today. Asking that in one place keeps a sold-out
// Envoy from holding every Fusion order's confirmation for ten minutes while
// the page shows no deal.
//
// Server-only: service-role reads, always scoped to the tenant.
// =====================================================================

import { currentVisitorKey, runningPriceTests, visitorPrices } from "./price-tests";
import {
  offerInDates,
  eligiblePostPurchaseDeals,
  isBuilderConfig,
  isSectionEnabled,
  resolveTierPrice,
  type OrderedLine,
  type PostPurchaseDeal,
  type PostPurchaseDealRow,
  type PriceTier,
  type StoreConfigV2,
} from "@scheniders/shared";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";
import { productsSoldByVariant, VariantReadError } from "@/lib/variant-products";
import { storefrontAvailable } from "@/lib/storefront-stock";
import { buildRuntimeContext } from "@/lib/storefront-runtime";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/** A failed read on the way to an answer. Callers decide what a failure
 *  costs them (the route answers 503; the checkout offers no deal). */
export class DealReadError extends Error {}

/** The columns every deal reader selects. */
export const DEAL_COLUMNS =
  "id, offer_product_id, trigger_product_ids, trigger_category_ids, offer_price, window_minutes, is_active, display_order, name, look, copy, last_chance_product_id, last_chance_price, starts_at, ends_at";

export interface OrderableProduct {
  id: string;
  name: string;
  image_url: string | null;
  tag_color: string | null;
  /** One unit at its own quantity tier: what the checkout would charge. */
  base: number;
  compareAt: number | null;
}

/** A deal the order qualifies for, with the product it sells, and its last
 *  chance when that one can be sold too. */
export interface OpenDeal {
  deal: PostPurchaseDeal;
  product: OrderableProduct;
  lastChance: { product: OrderableProduct; price: number } | null;
}

/** The categories each of these products sits in (its primary category and
 *  its memberships), for deals triggered by a category. */
export async function readCategoryMap(
  svc: Svc,
  tenantId: string,
  productIds: readonly string[],
): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (productIds.length === 0) return out;
  const [primary, memberships] = await Promise.all([
    svc.from("products").select("id, category_id").in("id", [...productIds]).eq("tenant_id", tenantId),
    svc.from("product_categories").select("product_id, category_id").in("product_id", [...productIds]).eq("tenant_id", tenantId),
  ]);
  if (primary.error) throw new DealReadError(`category read failed: ${primary.error.message}`);
  if (memberships.error) throw new DealReadError(`category read failed: ${memberships.error.message}`);
  const add = (pid: string, cid: string | null) => {
    if (!cid) return;
    const set = out.get(pid) ?? new Set<string>();
    set.add(cid);
    out.set(pid, set);
  };
  for (const p of primary.data ?? []) add(p.id, p.category_id);
  for (const m of memberships.data ?? []) add(m.product_id, m.category_id);
  return out;
}

/** The deals this order's lines trigger, reading categories only when some
 *  deal is triggered by one. */
export async function eligibleDealsFor(
  svc: Svc,
  tenantId: string,
  lines: readonly OrderedLine[],
  rows: readonly PostPurchaseDealRow[],
): Promise<PostPurchaseDeal[]> {
  // Only deals inside the dates the merchant set on the Offers page.
  const now = Date.now();
  const live = rows.filter((r) => offerInDates(r, now));
  const byCategory = live.some((r) => (r.trigger_category_ids?.length ?? 0) > 0);
  const paid = [...new Set(lines.filter((l) => l.price > 0).map((l) => l.product_id))];
  const categories = byCategory ? await readCategoryMap(svc, tenantId, paid) : undefined;
  return eligiblePostPurchaseDeals(lines, live, categories);
}

/** The store's active deals. */
export async function readDealRows(svc: Svc, tenantId: string): Promise<PostPurchaseDealRow[]> {
  const { data, error } = await svc
    .from("post_purchase_offers")
    .select(DEAL_COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("is_active", true);
  if (error) throw new DealReadError(`deal read failed: ${error.message}`);
  return data ?? [];
}

/**
 * The offer candidates that can actually be sold as one variant-less unit:
 * the same visible / active / not archived / not supply bar the checkout
 * applies to a cart line, stock on hand, and a listed price.
 */
export async function loadOrderable(
  svc: Svc,
  tenantId: string,
  ids: readonly string[],
): Promise<Map<string, OrderableProduct>> {
  const out = new Map<string, OrderableProduct>();
  if (ids.length === 0) return out;
  const [productsRead, tiersRead, hasVariants, priceTests, visitorKey] = await Promise.all([
    svc
      .from("products")
      .select("id, name, short_name, image_url, tag_color, price, website_price, compare_at_price, status, is_visible, is_archived, is_supply, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out")
      .in("id", [...ids])
      .eq("tenant_id", tenantId)
      .eq("is_visible", true)
      .eq("status", "active")
      .eq("is_archived", false)
      .not("is_supply", "is", true),
    // The product's own quantity tier for one unit, so an offer lands on the
    // same unit price the checkout would charge.
    svc
      .from("product_tiered_pricing")
      .select("product_id, min_quantity, max_quantity, price")
      .in("product_id", [...ids])
      .eq("tenant_id", tenantId),
    // A product sold by variant cannot be appended as a variant-less line:
    // the shopper never chose a size, and the checkout refuses such lines
    // too (lib/variant-products). Such products are not offered.
    productsSoldByVariant(svc, tenantId, [...ids]),
    // A deal on a product under a price test is measured against the price
    // this shopper was shown for it (lib/price-tests).
    runningPriceTests(tenantId),
    currentVisitorKey(),
  ]);
  const testPrices = visitorPrices(priceTests, visitorKey);
  if (productsRead.error) throw new DealReadError(`product read failed: ${productsRead.error.message}`);
  if (tiersRead.error) throw new DealReadError(`tier read failed: ${tiersRead.error.message}`);

  const tiersByProduct = new Map<string, PriceTier[]>();
  for (const t of tiersRead.data ?? []) {
    const list = tiersByProduct.get(t.product_id) ?? [];
    list.push({ min_quantity: t.min_quantity, max_quantity: t.max_quantity, price: Number(t.price) });
    tiersByProduct.set(t.product_id, list);
  }

  for (const p of productsRead.data ?? []) {
    if (hasVariants.has(p.id)) continue;
    if (storefrontAvailable(p) <= 0) continue;
    const listed = testPrices.get(p.id)?.arm.price ?? (Number(p.website_price ?? p.price) || 0);
    if (listed <= 0) continue;
    const base = resolveTierPrice(tiersByProduct.get(p.id), 1, listed);
    const compare = Number(p.compare_at_price) || 0;
    out.set(p.id, {
      id: p.id,
      name: p.short_name?.trim() || p.name,
      image_url: p.image_url,
      tag_color: p.tag_color,
      base,
      compareAt: compare > base ? compare : null,
    });
  }
  return out;
}

/** Keep the deals whose product can be sold now, at a price below today's.
 *  A "deal" at or above the price anyone pays today is not one. The same
 *  bar holds for the last chance; one that fails it is dropped, the deal
 *  stays. */
export function sellableDeals(
  deals: readonly PostPurchaseDeal[],
  products: ReadonlyMap<string, OrderableProduct>,
): OpenDeal[] {
  return deals.flatMap((deal) => {
    const product = products.get(deal.product_id);
    if (!product || deal.offer_price >= product.base) return [];
    const lastProduct = deal.lastChance ? products.get(deal.lastChance.product_id) : undefined;
    const lastChance =
      deal.lastChance && lastProduct && deal.lastChance.price < lastProduct.base
        ? { product: lastProduct, price: deal.lastChance.price }
        : null;
    return [{ deal, product, lastChance }];
  });
}

/** Every product a set of deals may sell: the offers and their last chances. */
export const dealProductIds = (deals: readonly PostPurchaseDeal[]): string[] => [
  ...new Set(deals.flatMap((d) => [d.product_id, ...(d.lastChance ? [d.lastChance.product_id] : [])])),
];

/** The deals an order with these lines can be offered right now, from the
 *  store's deal rows. Reads only when one is eligible. */
export async function openDealsFor(
  svc: Svc,
  tenantId: string,
  lines: readonly OrderedLine[],
  rows: readonly PostPurchaseDealRow[],
): Promise<OpenDeal[]> {
  if (rows.length === 0) return [];
  const eligible = await eligibleDealsFor(svc, tenantId, lines, rows);
  if (eligible.length === 0) return [];
  const products = await loadOrderable(svc, tenantId, dealProductIds(eligible));
  return sellableDeals(eligible, products);
}

/** Seconds past a deal's closing time before the confirmation goes, so the
 *  last-second yes lands before the message reads the order. */
export const DEAL_GRACE_SECONDS = 30;

/** The longest clock among these deals (minutes), or null when there is
 *  none. The checkout saves it on the order (orders.offer_window_minutes)
 *  so the upsell route never keeps a deal open past the confirmation hold. */
export function dealHoldMinutes(deals: readonly OpenDeal[]): number | null {
  if (deals.length === 0) return null;
  return Math.max(...deals.map((d) => d.deal.window_minutes));
}

/** How long the WhatsApp confirmation waits for these deals: until the
 *  longest one has closed, or 0 when there is none. */
export function dealHoldSeconds(deals: readonly OpenDeal[]): number {
  const minutes = dealHoldMinutes(deals);
  return minutes === null ? 0 : minutes * 60 + DEAL_GRACE_SECONDS;
}

/** True when the store's thank-you page will show the post-purchase offer
 *  section, so a deal can be seen at all. A page without the section gets
 *  it for every shop with offers (withOfferSection, the success page); only
 *  a section the merchant placed and switched off keeps offers away. */
export function thankYouPageShowsOffers(v2: StoreConfigV2 | null | undefined): boolean {
  if (!isBuilderConfig(v2)) return true;
  const page = v2.pages.find((p) => p.page_id === "checkout_success");
  if (!page || !Array.isArray(page.sections)) return true;
  const placed = page.sections.filter((s) => s.type === "post_purchase_offer");
  if (placed.length === 0) return true;
  const runtime = buildRuntimeContext({
    pageId: "checkout_success",
    locale: v2.default_locale ?? "ar",
    now: new Date(),
  });
  return placed.some((s) => isSectionEnabled(s, runtime));
}

/** The deals a just-placed order opens, from the deal rows the checkout
 *  read alongside its catalogue. The order is already saved when this runs,
 *  so a failed read must not fail the checkout: it opens no deal, and the
 *  WhatsApp confirmation then goes at once. */
export async function dealsOpenAtCheckout(
  svc: Svc,
  tenantId: string,
  lines: readonly OrderedLine[],
  rowsRead: { data: PostPurchaseDealRow[] | null; error: { message: string } | null },
): Promise<OpenDeal[]> {
  if (rowsRead.error) {
    console.error("[checkout] post-purchase deals read failed:", rowsRead.error.message);
    return [];
  }
  try {
    return await openDealsFor(svc, tenantId, lines, rowsRead.data ?? []);
  } catch (err) {
    if (!(err instanceof DealReadError || err instanceof VariantReadError)) throw err;
    console.error("[checkout] post-purchase deal products read failed:", err.message);
    return [];
  }
}
