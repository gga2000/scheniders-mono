import { NextResponse } from "next/server";
import { z } from "zod";
import {
  computeDeliveryFee,
  eligiblePostPurchaseDeals,
  eligiblePostPurchaseOffers,
  postPurchaseDealExpiresAt,
  postPurchasePrice,
  resolveProductAttributes,
  resolveTierPrice,
  resolveGovernorate,
  type OrderBumpOffer,
  type PriceTier,
  type ResolvedProductAttribute,
  type StoreConfigV2,
} from "@scheniders/shared";
import type { Json } from "@scheniders/supabase";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import {
  UPSELL_WINDOW_MS,
  upsellProofSecret,
  verifyUpsellProof,
} from "@/lib/order-upsell-proof";
import { tenantOrderBlock, type TenantOrderGateRow } from "@/lib/tenant-order-gate";
import { productsSoldByVariant, VariantReadError } from "@/lib/variant-products";
import { storefrontAvailable } from "@/lib/storefront-stock";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// =====================================================================
// Post-purchase upsell — GET lists offers, POST accepts one
// =====================================================================
// The thank-you page may offer one more add-on and append it to the order
// that was JUST placed, without a second checkout. Who may do that, and
// when, is the whole design:
//
//   - WHO: the caller presents the `x-upsell-proof` the checkout minted in
//     the response that created this order (lib/order-upsell-proof). The
//     order id alone proves nothing — it reaches merchant tools, webhooks
//     and couriers — and the order number is sequential. The tenant comes
//     from the proof, never from the request.
//   - WHEN: the order is still `new` (ops have not touched it) and under
//     UPSELL_WINDOW_MS old, checked against the database row, not the proof.
//   - WHAT: first the merchant's fixed-price deals (post_purchase_offers:
//     a product at a set price after an order containing a trigger product,
//     open for `window_minutes` from the moment the order was placed), then
//     the merchant's order bumps for something in the order. Eligibility,
//     price and the deal's closing time are re-derived from the database on
//     every POST. The GET is only a suggestion.
//
// Every refusal of WHO or WHEN is the same 404, so the route cannot be used
// to learn whether an order exists. This does not touch /api/checkout/orders;
// that contract is frozen.
// =====================================================================

const PROOF_HEADER = "x-upsell-proof";

const acceptSchema = z.object({ product_id: z.string().uuid() });

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/** What a stored order line must look like for eligibility. Lines that do
 *  not parse are kept on the order untouched — only their ids are needed
 *  here, and rewriting a line we do not understand would lose data. */
const lineSchema = z.object({ product_id: z.string(), quantity: z.number(), price: z.number() });

interface OwnedOrder {
  id: string;
  tenantId: string;
  /** The stored items array, exactly as read — appended to, never rebuilt. */
  rawItems: Json[];
  lines: Array<{ product_id: string; quantity: number; price: number }>;
  price: number;
  deliveryFee: number;
  governorate: string | null;
  createdAt: string;
  version: number;
}

class UpsellReadError extends Error {}

const notFound = () => NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
const unavailable = () =>
  NextResponse.json({ success: false, error: "Try again shortly" }, { status: 503 });

/** The proof's claims, when it is valid for THIS order id. */
function provenTenant(req: Request, orderId: string): string | null {
  const secret = upsellProofSecret();
  if (!secret) return null;
  const proof = verifyUpsellProof(req.headers.get(PROOF_HEADER), secret);
  if (!proof || proof.orderId !== orderId) return null;
  return proof.tenantId;
}

async function loadOrder(svc: Svc, orderId: string, tenantId: string): Promise<OwnedOrder | null> {
  const { data: order, error } = await svc
    .from("orders")
    .select("id, tenant_id, status, items, price, delivery_fee, governorate_code, created_at, version, deleted_at")
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) throw new UpsellReadError(`order read failed: ${error.message}`);
  if (!order || order.deleted_at) return null;
  if (order.status !== "new") return null;
  if (Date.now() - new Date(order.created_at).getTime() > UPSELL_WINDOW_MS) return null;

  const rawItems: Json[] = Array.isArray(order.items) ? order.items : [];
  const lines = rawItems.flatMap((item) => {
    const parsed = lineSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
  return {
    id: order.id,
    tenantId,
    rawItems,
    lines,
    price: Number(order.price) || 0,
    deliveryFee: Number(order.delivery_fee) || 0,
    governorate: order.governorate_code,
    createdAt: order.created_at,
    version: order.version,
  };
}

interface TenantRow extends TenantOrderGateRow {
  store_config_v2: StoreConfigV2 | null;
}

async function loadTenant(svc: Svc, tenantId: string): Promise<TenantRow | null> {
  const { data, error } = await svc
    .from("tenants")
    .select("status, is_prospect, restrictions, store_config_v2")
    .eq("id", tenantId)
    .maybeSingle();
  if (error) throw new UpsellReadError(`tenant read failed: ${error.message}`);
  // Cast for the same reason as the checkout: `restrictions` and the
  // 'limited' status are newer than the generated DB types.
  return (data as unknown as TenantRow | null) ?? null;
}

interface PricedOffer {
  /** "deal": the merchant's fixed-price post-purchase deal, with a closing
   *  time. "bump": an order bump offered again at its percentage. */
  kind: "deal" | "bump";
  product_id: string;
  name: string;
  image_url: string | null;
  base_price: number;
  offer_price: number;
  /** The product's own struck "was" price, when it has one above base. */
  compare_at_price: number | null;
  discount_percentage: number;
  headline: string | null;
  description: string | null;
  /** Deals only: when the server stops accepting it (ISO). Never moves. */
  expires_at: string | null;
  /** Deals only: the product's merchant attributes (notes, longevity…). */
  attributes: ResolvedProductAttribute[];
  /** What the courier would collect for the whole order with this added. */
  total_if_added: number;
}

/** An offer before the order-specific total is attached. */
type BaseOffer = Omit<PricedOffer, "total_if_added">;

interface OrderableProduct {
  id: string;
  name: string;
  image_url: string | null;
  /** One unit at its own quantity tier — what the checkout would charge. */
  base: number;
  compareAt: number | null;
}

/**
 * The offer candidates that can actually be sold as one variant-less unit:
 * the same visible / active / not archived / not supply bar the checkout
 * applies to a cart line, stock on hand, and a listed price.
 */
async function loadOrderable(
  svc: Svc,
  tenantId: string,
  ids: string[],
): Promise<Map<string, OrderableProduct>> {
  const out = new Map<string, OrderableProduct>();
  if (ids.length === 0) return out;
  const { data: products, error: productsErr } = await svc
    .from("products")
    .select("id, name, short_name, image_url, price, website_price, compare_at_price, status, is_visible, is_archived, is_supply, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out")
    .in("id", ids)
    .eq("tenant_id", tenantId)
    .eq("is_visible", true)
    .eq("status", "active")
    .eq("is_archived", false)
    .not("is_supply", "is", true);
  if (productsErr) throw new UpsellReadError(`product read failed: ${productsErr.message}`);

  // The product's own quantity tier for one unit, so a percentage lands on
  // the same unit price the checkout bump uses.
  const { data: tierRows, error: tiersErr } = await svc
    .from("product_tiered_pricing")
    .select("product_id, min_quantity, max_quantity, price")
    .in("product_id", ids)
    .eq("tenant_id", tenantId);
  if (tiersErr) throw new UpsellReadError(`tier read failed: ${tiersErr.message}`);
  const tiersByProduct = new Map<string, PriceTier[]>();
  for (const t of tierRows ?? []) {
    const list = tiersByProduct.get(t.product_id) ?? [];
    list.push({ min_quantity: t.min_quantity, max_quantity: t.max_quantity, price: Number(t.price) });
    tiersByProduct.set(t.product_id, list);
  }

  // A product sold by variant cannot be appended as a variant-less line: the
  // shopper never chose a size, and the checkout refuses such lines too (the
  // same rule, lib/variant-products). Such products are not offered here.
  const hasVariants = await productsSoldByVariant(svc, tenantId, ids);

  for (const p of products ?? []) {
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
      base,
      compareAt: compare > base ? compare : null,
    });
  }
  return out;
}

/** Merchant attributes for the deal products. Enrichment only: a failed read
 *  shows the deal without them rather than hiding it. */
async function loadAttributes(
  svc: Svc,
  tenantId: string,
  ids: string[],
): Promise<Map<string, ResolvedProductAttribute[]>> {
  const out = new Map<string, ResolvedProductAttribute[]>();
  if (ids.length === 0) return out;
  const [defs, values] = await Promise.all([
    svc
      .from("product_attribute_defs")
      .select("id, key, name_i18n, kind, options, group_keys, range_min, range_max, unit_i18n, is_filterable, is_comparable, display_order")
      .eq("tenant_id", tenantId),
    svc
      .from("product_attribute_values")
      .select("product_id, attribute_def_id, value")
      .eq("tenant_id", tenantId)
      .in("product_id", ids),
  ]);
  if (defs.error || values.error) {
    console.error("[upsell] attribute read failed", defs.error?.message ?? values.error?.message);
    return out;
  }
  for (const id of ids) {
    const rows = (values.data ?? []).filter((v) => v.product_id === id);
    if (rows.length) out.set(id, resolveProductAttributes(defs.data ?? [], rows));
  }
  return out;
}

/** The merchant's fixed-price deals this order qualifies for, still open. */
async function loadDeals(svc: Svc, order: OwnedOrder): Promise<BaseOffer[]> {
  const { data: rows, error } = await svc
    .from("post_purchase_offers")
    .select("id, offer_product_id, trigger_product_ids, offer_price, window_minutes, is_active, display_order")
    .eq("tenant_id", order.tenantId)
    .eq("is_active", true);
  if (error) throw new UpsellReadError(`deal read failed: ${error.message}`);

  const now = Date.now();
  const deals = eligiblePostPurchaseDeals(order.lines, rows ?? [])
    .map((d) => ({ ...d, expiresAt: postPurchaseDealExpiresAt(order.createdAt, d.window_minutes) }))
    // The clock is real: once it reaches zero the deal is gone for this
    // order, whatever the page in the browser still shows.
    .filter((d) => d.expiresAt > now);
  if (deals.length === 0) return [];

  const ids = deals.map((d) => d.product_id);
  const [products, attributes] = await Promise.all([
    loadOrderable(svc, order.tenantId, ids),
    loadAttributes(svc, order.tenantId, ids),
  ]);
  return deals.flatMap((d) => {
    const p = products.get(d.product_id);
    // A "deal" at or above the price anyone pays today is not one.
    if (!p || d.offer_price >= p.base) return [];
    return [
      {
        kind: "deal" as const,
        product_id: p.id,
        name: p.name,
        image_url: p.image_url,
        base_price: p.base,
        offer_price: d.offer_price,
        compare_at_price: p.compareAt,
        discount_percentage: Math.round(((p.base - d.offer_price) / p.base) * 100),
        headline: null,
        description: null,
        expires_at: new Date(d.expiresAt).toISOString(),
        attributes: attributes.get(p.id) ?? [],
      },
    ];
  });
}

/** The merchant's order bumps for something in the order, best first. */
async function loadBumps(svc: Svc, order: OwnedOrder): Promise<BaseOffer[]> {
  const orderedIds = [...new Set(order.lines.map((l) => l.product_id))];
  if (orderedIds.length === 0) return [];

  const { data: bumpRows, error: bumpsErr } = await svc
    .from("product_order_bumps")
    .select("product_id, bump_product_id, discount_percentage, headline, description, is_active, display_order")
    .in("product_id", orderedIds)
    .eq("tenant_id", order.tenantId)
    .eq("is_active", true);
  if (bumpsErr) throw new UpsellReadError(`bump read failed: ${bumpsErr.message}`);

  const bumps: OrderBumpOffer[] = (bumpRows ?? []).map((b) => ({
    product_id: b.product_id,
    bump_product_id: b.bump_product_id,
    discount_percentage: Number(b.discount_percentage),
    headline: b.headline,
    description: b.description,
    is_active: b.is_active,
    display_order: b.display_order,
  }));
  const offers = eligiblePostPurchaseOffers(order.lines, bumps);
  if (offers.length === 0) return [];

  const products = await loadOrderable(svc, order.tenantId, offers.map((o) => o.product_id));
  return offers.flatMap((offer) => {
    const p = products.get(offer.product_id);
    if (!p) return [];
    return [
      {
        kind: "bump" as const,
        product_id: p.id,
        name: p.name,
        image_url: p.image_url,
        base_price: p.base,
        offer_price: postPurchasePrice(p.base, offer),
        compare_at_price: p.compareAt,
        discount_percentage: offer.discount_percentage,
        headline: offer.headline ?? null,
        description: offer.description ?? null,
        expires_at: null,
        attributes: [],
      },
    ];
  });
}

/** Deals first (the merchant chose them for exactly this moment), then the
 *  bumps for products no deal already covers. */
async function loadOffers(svc: Svc, order: OwnedOrder): Promise<BaseOffer[]> {
  const [deals, bumps] = await Promise.all([loadDeals(svc, order), loadBumps(svc, order)]);
  const dealt = new Set(deals.map((d) => d.product_id));
  return [...deals, ...bumps.filter((b) => !dealt.has(b.product_id))];
}

/** What the courier collects — the same sum the checkout returns as `total`.
 *  `price` is stored net of the discount (apps/platform/lib/order-money.ts),
 *  so this is price + delivery. */
const orderTotal = (price: number, delivery: number) => price + delivery;

/** The line subtotal before any discount: what the delivery engine reads at
 *  checkout (its free-delivery threshold is on the pre-discount subtotal). */
const lineSubtotal = (lines: OwnedOrder["lines"]) =>
  lines.reduce((sum, l) => sum + l.price * l.quantity, 0);

/**
 * The order's price and delivery fee once one unit at `offerPrice` is added.
 * Delivery is the shared engine's call, exactly as at checkout: a basket that
 * now clears the free-delivery threshold stops paying for it. A fee someone
 * on the merchant's side already changed by hand is theirs and is left alone:
 * recompute only when the stored fee is still the engine's.
 */
function afterAdding(order: OwnedOrder, tenant: TenantRow, offerPrice: number) {
  const shipping = tenant.store_config_v2?.commerce?.shipping;
  // Orders store the OMS code (BGD); the delivery engine speaks the shared two-letter one.
  const governorate = order.governorate ? (resolveGovernorate(order.governorate)?.code ?? null) : null;
  const paidCount = order.lines.reduce((n, l) => n + l.quantity, 0);
  const subtotalBefore = lineSubtotal(order.lines);
  const engineFee = computeDeliveryFee(subtotalBefore, paidCount, { shipping, governorate });
  const deliveryFee =
    order.deliveryFee === engineFee
      ? computeDeliveryFee(subtotalBefore + offerPrice, paidCount + 1, { shipping, governorate })
      : order.deliveryFee;
  // The add-on carries no share of the order's discount, so it adds its full
  // offer price to the (already net) `price`.
  return { price: order.price + offerPrice, deliveryFee };
}

const withTotals = (order: OwnedOrder, tenant: TenantRow, offers: BaseOffer[]): PricedOffer[] =>
  offers.map((o) => {
    const next = afterAdding(order, tenant, o.offer_price);
    return { ...o, total_if_added: orderTotal(next.price, next.deliveryFee) };
  });

const alreadyAdded = (order: OwnedOrder) =>
  NextResponse.json({
    success: true,
    already_added: true,
    total: orderTotal(order.price, order.deliveryFee),
    delivery_fee: order.deliveryFee,
  });

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx): Promise<NextResponse> {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return notFound();
  const tenantId = provenTenant(req, id);
  if (!tenantId) return notFound();

  const svc = createSupabaseServiceClient();
  try {
    const [order, tenant] = await Promise.all([loadOrder(svc, id, tenantId), loadTenant(svc, tenantId)]);
    if (!order || !tenant || tenantOrderBlock(tenant)) return notFound();
    const offers = withTotals(order, tenant, await loadOffers(svc, order));
    return NextResponse.json({
      success: true,
      offers,
      order_total: orderTotal(order.price, order.deliveryFee),
      // The deal page runs its countdown against this, not the phone's clock.
      server_now: Date.now(),
    });
  } catch (e) {
    if (!(e instanceof UpsellReadError || e instanceof VariantReadError)) throw e;
    console.error("[upsell] GET", e.message);
    return unavailable();
  }
}

export async function POST(req: Request, { params }: Ctx): Promise<NextResponse> {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return notFound();

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = acceptSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Invalid body" }, { status: 400 });
  }
  const productId = parsed.data.product_id;

  const tenantId = provenTenant(req, id);
  if (!tenantId) return notFound();

  const svc = createSupabaseServiceClient();
  try {
    const [order, tenant] = await Promise.all([loadOrder(svc, id, tenantId), loadTenant(svc, tenantId)]);
    if (!order || !tenant || tenantOrderBlock(tenant)) return notFound();

    // Idempotent: a double tap, or a retry after a lost response, finds the
    // add-on already on the order and reports the order as it stands rather
    // than appending a second one.
    if (order.lines.some((l) => l.product_id === productId)) return alreadyAdded(order);

    // Re-derive eligibility and price HERE. The GET response is a suggestion;
    // this is the only place the number that lands on the order is decided.
    const offer = (await loadOffers(svc, order)).find((o) => o.product_id === productId);
    if (!offer) {
      return NextResponse.json({ success: false, error: "Offer not available" }, { status: 409 });
    }

    const line = {
      product_id: offer.product_id,
      variant_id: null,
      name: offer.name,
      variant_name: null,
      price: offer.offer_price,
      quantity: 1,
    };
    const next = afterAdding(order, tenant, offer.offer_price);

    // Optimistic on `version`, which a BEFORE UPDATE trigger bumps on every
    // write: if anything changed the order since the read above, zero rows
    // match and nothing lands on top of that change. `status = new` is
    // re-asserted in the same statement. Inventory: `new` maps to the CLOSED
    // phase (inv_phase), so this items change reserves nothing now; the move
    // to `confirmed` applies inv_apply to every line, the add-on included.
    const { data: updated, error: updateErr } = await svc
      .from("orders")
      .update({ items: [...order.rawItems, line], price: next.price, delivery_fee: next.deliveryFee })
      .eq("id", order.id)
      .eq("tenant_id", order.tenantId)
      .eq("version", order.version)
      .eq("status", "new")
      .select("price, delivery_fee")
      .maybeSingle();
    if (updateErr) {
      console.error("[upsell] POST update failed", updateErr.message);
      return unavailable();
    }
    if (!updated) {
      // Lost a race. If the race was this same add-on (a concurrent double
      // submit), that is success; anything else changed the order under us.
      const current = await loadOrder(svc, id, tenantId);
      if (current?.lines.some((l) => l.product_id === productId)) return alreadyAdded(current);
      return NextResponse.json({ success: false, error: "Order changed" }, { status: 409 });
    }

    return NextResponse.json({
      success: true,
      offer_price: offer.offer_price,
      total: orderTotal(Number(updated.price) || 0, Number(updated.delivery_fee) || 0),
      // The thank-you receipt redraws its delivery line from this.
      delivery_fee: Number(updated.delivery_fee) || 0,
    });
  } catch (e) {
    if (!(e instanceof UpsellReadError || e instanceof VariantReadError)) throw e;
    console.error("[upsell] POST", e.message);
    return unavailable();
  }
}
