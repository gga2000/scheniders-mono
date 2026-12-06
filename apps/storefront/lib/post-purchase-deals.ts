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

import {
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
  "id, offer_product_id, trigger_product_ids, offer_price, window_minutes, is_active, display_order";

export interface OrderableProduct {
  id: string;
  name: string;
  image_url: string | null;
  tag_color: string | null;
  /** One unit at its own quantity tier: what the checkout would charge. */
  base: number;
  compareAt: number | null;
}

/** A deal the order qualifies for, with the product it sells. */
export interface OpenDeal {
  deal: PostPurchaseDeal;
  product: OrderableProduct;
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
  const [productsRead, tiersRead, hasVariants] = await Promise.all([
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
  ]);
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
    const listed = Number(p.website_price ?? p.price) || 0;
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
 *  A "deal" at or above the price anyone pays today is not one. */
export function sellableDeals(
  deals: readonly PostPurchaseDeal[],
  products: ReadonlyMap<string, OrderableProduct>,
): OpenDeal[] {
  return deals.flatMap((deal) => {
    const product = products.get(deal.product_id);
    return product && deal.offer_price < product.base ? [{ deal, product }] : [];
  });
}

/** The deals an order with these lines can be offered right now, from the
 *  store's deal rows. Reads only when one is eligible. */
export async function openDealsFor(
  svc: Svc,
  tenantId: string,
  lines: readonly OrderedLine[],
  rows: readonly PostPurchaseDealRow[],
): Promise<OpenDeal[]> {
  const eligible = eligiblePostPurchaseDeals(lines, rows);
  if (eligible.length === 0) return [];
  const products = await loadOrderable(svc, tenantId, eligible.map((d) => d.product_id));
  return sellableDeals(eligible, products);
}

/** Seconds past a deal's closing time before the confirmation goes, so the
 *  last-second yes lands before the message reads the order. */
export const DEAL_GRACE_SECONDS = 30;

/** How long the WhatsApp confirmation waits for these deals: until the
 *  longest one has closed, or 0 when there is none. */
export function dealHoldSeconds(deals: readonly OpenDeal[]): number {
  if (deals.length === 0) return 0;
  return Math.max(...deals.map((d) => d.deal.window_minutes)) * 60 + DEAL_GRACE_SECONDS;
}

/** True when the store's thank-you page shows the post-purchase offer
 *  section, so a deal can be seen at all. The page's default sections hold
 *  no offer, so a page with none shows none. */
export function thankYouPageShowsOffers(v2: StoreConfigV2 | null | undefined): boolean {
  if (!isBuilderConfig(v2)) return false;
  const page = v2.pages.find((p) => p.page_id === "checkout_success");
  if (!page || !Array.isArray(page.sections)) return false;
  const runtime = buildRuntimeContext({
    pageId: "checkout_success",
    locale: v2.default_locale ?? "ar",
    now: new Date(),
  });
  return page.sections.some((s) => s.type === "post_purchase_offer" && isSectionEnabled(s, runtime));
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
