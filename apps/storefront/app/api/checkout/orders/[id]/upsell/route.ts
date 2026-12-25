import { NextResponse } from "next/server";
import { z } from "zod";
import {
  codRiskReasonsOf,
  computeDeliveryFee,
  eligiblePostPurchaseOffers,
  hasOfferLine,
  offerDeliveryFee,
  offerInDates,
  parseDealCopy,
  postPurchaseDealExpiresAt,
  postPurchasePrice,
  resolveProductAttributes,
  resolveGovernorate,
  type DealCopyOverrides,
  type DealLook,
  type LiveOffers,
  type OfferLineMark,
  type OfferPlacement,
  type OrderBumpOffer,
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
import { VariantReadError } from "@/lib/variant-products";
import {
  DealReadError,
  dealProductIds,
  eligibleDealsFor,
  loadOrderable,
  readDealRows,
  sellableDeals,
} from "@/lib/post-purchase-deals";
import { queueOrderConfirmation } from "@/lib/order-confirmation-queue";
import { visitorOffers } from "@/lib/offer-key";
import { liveOffersFresh } from "@/lib/store-offers";
import { readStoreOffersOn } from "@/lib/offer-gate";
import { mainOfferDeclined, recordOfferEvents, type OfferEvent } from "@/lib/offer-events";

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
//     every POST. The GET is only a suggestion. One add-on per order: once
//     any line came from an offer (the order form's add-on box, this page,
//     or staff), nothing more is offered or accepted, so an accepted add-on
//     never opens offers of its own.
//   - WHICH SHOPS: offers belong to the 25,000 plans and up and stop when
//     the merchant pauses them (lib/offer-gate); an order the COD risk
//     check flagged is offered nothing.
//   - LAST CHANCE: a deal may carry one more offer after a "no" (its own
//     product and price, inside the same clock). It opens only once the
//     main offer's "no" is recorded for this order (offer_events).
//
// Every offer shown, taken or refused here is counted in offer_events for
// the merchant's Offers page.
//
// Every refusal of WHO or WHEN is the same 404, so the route cannot be used
// to learn whether an order exists. This does not touch /api/checkout/orders;
// that contract is frozen.
// =====================================================================

const PROOF_HEADER = "x-upsell-proof";

/** A yes names the add-on (and, for the last chance, says so). A no to the
 *  main deal (`step: "main"`) opens its last chance when it has one; a final
 *  no ends the deal step for the order. */
const actionSchema = z.union([
  z.object({ product_id: z.string().uuid(), placement: z.enum(["after_order", "last_chance"]).optional() }),
  z.object({ declined: z.literal(true), step: z.literal("main").optional() }),
]);

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/** What a stored order line must look like for eligibility. Lines that do
 *  not parse are kept on the order untouched — only their ids are needed
 *  here, and rewriting a line we do not understand would lose data. */
const lineSchema = z.object({ product_id: z.string(), quantity: z.number(), price: z.number() });


interface OwnedOrder {
  id: string;
  tenantId: string;
  lines: Array<{ product_id: string; quantity: number; price: number }>;
  /** One add-on per order: once any line came from an offer, no more
   *  offers. This also stops an accepted add-on from triggering more deals
   *  or bumps of its own. */
  hasAddOn: boolean;
  /** The COD risk check flagged the order: no offers on it. */
  risky: boolean;
  price: number;
  deliveryFee: number;
  governorate: string | null;
  createdAt: string;
  /** The deal clock the checkout held the confirmation for, if any. */
  heldMinutes: number | null;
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
    .select("id, tenant_id, status, items, price, delivery_fee, governorate_code, created_at, version, deleted_at, attention_reasons, offer_window_minutes")
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) throw new UpsellReadError(`order read failed: ${error.message}`);
  if (!order || order.deleted_at) return null;
  if (order.status !== "new") return null;
  if (Date.now() - new Date(order.created_at).getTime() > UPSELL_WINDOW_MS) return null;

  const items: Json[] = Array.isArray(order.items) ? order.items : [];
  const lines = items.flatMap((item) => {
    const parsed = lineSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
  return {
    id: order.id,
    tenantId,
    lines,
    hasAddOn: hasOfferLine(items),
    // Only the buyer's own risk: a WhatsApp message that failed marks the order too.
    risky: codRiskReasonsOf(order.attention_reasons).length > 0,
    price: Number(order.price) || 0,
    deliveryFee: Number(order.delivery_fee) || 0,
    governorate: order.governorate_code,
    createdAt: order.created_at,
    heldMinutes: order.offer_window_minutes,
    version: order.version,
  };
}

interface TenantRow extends TenantOrderGateRow {
  store_config_v2: StoreConfigV2 | null;
  /** The shop's live offers and the shopper's own code, read fresh: a delivery offer sets the fee here as at checkout. */
  offers: LiveOffers;
}

/** The order may be offered something at all. */
const offerable = (order: OwnedOrder) => !order.hasAddOn && !order.risky;

async function loadTenant(svc: Svc, tenantId: string): Promise<TenantRow | null> {
  const [{ data, error }, offers] = await Promise.all([
    svc.from("tenants").select("status, is_prospect, restrictions, store_config_v2").eq("id", tenantId).maybeSingle(),
    visitorOffers(tenantId).then((visitor) => liveOffersFresh(tenantId, visitor)),
  ]);
  if (error) throw new UpsellReadError(`tenant read failed: ${error.message}`);
  // Cast for the same reason as the checkout: `restrictions` and the
  // 'limited' status are newer than the generated DB types.
  const row = data as unknown as Omit<TenantRow, "offers"> | null;
  return row ? { ...row, offers } : null;
}

/** A deal's last chance as the page shows it. */
interface LastChanceOffer {
  product_id: string;
  name: string;
  image_url: string | null;
  tag_color: string | null;
  base_price: number;
  offer_price: number;
  compare_at_price: number | null;
  total_if_added: number;
}

interface PricedOffer {
  /** "deal": the merchant's fixed-price post-purchase deal, with a closing
   *  time. "bump": an order bump offered again at its price. */
  kind: "deal" | "bump";
  /** The offer row (post_purchase_offers.id / product_order_bumps.id), or
   *  null for a bump read before ids were kept. */
  offer_id: string | null;
  /** The merchant's name for the offer (deals). */
  offer_name: string | null;
  /** Deals: the short card (default) or the story page. */
  look: DealLook;
  /** Deals: the merchant's own words for this offer. */
  copy: DealCopyOverrides;
  /** Deals: one more offer after a "no", or null. */
  last_chance: LastChanceOffer | null;
  product_id: string;
  name: string;
  image_url: string | null;
  /** The product's chip colour, snapshotted onto the order line as the
   *  checkout does, so the orders page draws the add-on like any line. */
  tag_color: string | null;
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

/** An offer before the order-specific totals are attached. */
type BaseOffer = Omit<PricedOffer, "total_if_added" | "last_chance"> & {
  last_chance: Omit<LastChanceOffer, "total_if_added"> | null;
};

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
  const now = Date.now();
  const deals = (await eligibleDealsFor(svc, order.tenantId, order.lines, await readDealRows(svc, order.tenantId)))
    // The clock is real: once it reaches zero the deal is gone for this
    // order, whatever the page in the browser still shows. It closes at the
    // earlier of the deal's window now and the one the checkout held the
    // WhatsApp confirmation for, so a clock changed on the Offers page while
    // this order is open never outlives the hold.
    .filter((d) => postPurchaseDealExpiresAt(order.createdAt, d.window_minutes, order.heldMinutes) > now);
  if (deals.length === 0) return [];

  const [products, attributes] = await Promise.all([
    loadOrderable(svc, order.tenantId, dealProductIds(deals)),
    loadAttributes(svc, order.tenantId, deals.map((d) => d.product_id)),
  ]);
  return sellableDeals(deals, products).map(({ deal, product: p, lastChance }) => ({
    kind: "deal" as const,
    offer_id: deal.id,
    offer_name: deal.name,
    look: deal.look,
    copy: parseDealCopy(deal.copy),
    last_chance: lastChance
      ? {
          product_id: lastChance.product.id,
          name: lastChance.product.name,
          image_url: lastChance.product.image_url,
          tag_color: lastChance.product.tag_color,
          base_price: lastChance.product.base,
          offer_price: lastChance.price,
          compare_at_price: lastChance.product.compareAt,
        }
      : null,
    product_id: p.id,
    name: p.name,
    image_url: p.image_url,
    tag_color: p.tag_color,
    base_price: p.base,
    offer_price: deal.offer_price,
    compare_at_price: p.compareAt,
    discount_percentage: Math.round(((p.base - deal.offer_price) / p.base) * 100),
    headline: null,
    description: null,
    expires_at: new Date(postPurchaseDealExpiresAt(order.createdAt, deal.window_minutes, order.heldMinutes)).toISOString(),
    attributes: attributes.get(p.id) ?? [],
  }));
}

/** The merchant's order bumps for something in the order, best first. */
async function loadBumps(svc: Svc, order: OwnedOrder): Promise<BaseOffer[]> {
  const orderedIds = [...new Set(order.lines.map((l) => l.product_id))];
  if (orderedIds.length === 0) return [];

  const { data: bumpRows, error: bumpsErr } = await svc
    .from("product_order_bumps")
    .select("id, product_id, bump_product_id, discount_percentage, fixed_price, headline, description, is_active, display_order, starts_at, ends_at")
    .in("product_id", orderedIds)
    .eq("tenant_id", order.tenantId)
    .eq("is_active", true);
  if (bumpsErr) throw new UpsellReadError(`bump read failed: ${bumpsErr.message}`);

  // Only inside the dates the merchant set on the Offers page.
  const bumps: OrderBumpOffer[] = (bumpRows ?? []).filter((b) => offerInDates(b)).map((b) => ({
    id: b.id,
    product_id: b.product_id,
    bump_product_id: b.bump_product_id,
    discount_percentage: Number(b.discount_percentage),
    fixed_price: b.fixed_price,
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
        offer_id: offer.bump_id,
        offer_name: null,
        look: "card" as const,
        copy: {},
        last_chance: null,
        product_id: p.id,
        name: p.name,
        image_url: p.image_url,
        tag_color: p.tag_color,
        base_price: p.base,
        offer_price: postPurchasePrice(p.base, offer),
        compare_at_price: p.compareAt,
        discount_percentage:
          p.base > 0 ? Math.round(((p.base - postPurchasePrice(p.base, offer)) / p.base) * 100) : offer.discount_percentage,
        headline: offer.headline ?? null,
        description: offer.description ?? null,
        expires_at: null,
        attributes: [],
      },
    ];
  });
}

/** Deals first (the merchant chose them for exactly this moment), then the
 *  bumps for products no deal already covers. None when the store's offers
 *  are off (plan or pause). */
async function loadOffers(svc: Svc, order: OwnedOrder): Promise<BaseOffer[]> {
  if (!(await readStoreOffersOn(svc, order.tenantId))) return [];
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
 * Delivery is the shared engine's call, exactly as at checkout, the shop's
 * delivery offers included: a basket that now clears the free-delivery
 * threshold stops paying for it. A fee someone
 * on the merchant's side already changed by hand is theirs and is left alone:
 * recompute only when the stored fee is still the engine's.
 */
function afterAdding(order: OwnedOrder, tenant: TenantRow, sold: { product_id: string; offer_price: number }) {
  const offerPrice = sold.offer_price;
  const shipping = tenant.store_config_v2?.commerce?.shipping;
  // Orders store the OMS code (BGD); the delivery engine speaks the shared two-letter one.
  const governorate = order.governorate ? (resolveGovernorate(order.governorate)?.code ?? null) : null;
  const now = new Date();
  const feeFor = (lines: OwnedOrder["lines"]) =>
    offerDeliveryFee(
      computeDeliveryFee(lineSubtotal(lines), lines.reduce((n, l) => n + l.quantity, 0), { shipping, governorate }),
      tenant.offers,
      lines.map((l) => ({ productId: l.product_id, unitPrice: l.price, quantity: l.quantity })),
      governorate,
      now,
    ).fee;
  const deliveryFee =
    order.deliveryFee === feeFor(order.lines)
      ? feeFor([...order.lines, { product_id: sold.product_id, price: offerPrice, quantity: 1 }])
      : order.deliveryFee;
  // The add-on carries no share of the order's discount, so it adds its full
  // offer price to the (already net) `price`.
  return { price: order.price + offerPrice, deliveryFee };
}

const totalIfAdded = (order: OwnedOrder, tenant: TenantRow, sold: { product_id: string; offer_price: number }) => {
  const next = afterAdding(order, tenant, sold);
  return orderTotal(next.price, next.deliveryFee);
};

const withTotals = (order: OwnedOrder, tenant: TenantRow, offers: BaseOffer[]): PricedOffer[] =>
  offers.map((o) => ({
    ...o,
    total_if_added: totalIfAdded(order, tenant, o),
    last_chance: o.last_chance
      ? { ...o.last_chance, total_if_added: totalIfAdded(order, tenant, o.last_chance) }
      : null,
  }));

/** One offer_events row for this order. Bumps read before their ids were
 *  kept have none and are not counted. */
function offerEvent(
  order: OwnedOrder,
  offer: BaseOffer,
  placement: OfferPlacement,
  event: OfferEvent["event"],
): OfferEvent[] {
  if (!offer.offer_id) return [];
  const last = placement === "last_chance" ? offer.last_chance : null;
  return [
    {
      tenant_id: order.tenantId,
      order_id: order.id,
      source: offer.kind,
      offer_id: offer.offer_id,
      product_id: last ? last.product_id : offer.product_id,
      placement,
      event,
      price: last ? last.offer_price : offer.offer_price,
    },
  ];
}

/** The offer a yes may take, and what it sells: the main offer for
 *  `after_order`, or a deal's last chance once its main "no" is recorded. */
async function pickOffer(
  svc: Svc,
  order: OwnedOrder,
  offers: readonly BaseOffer[],
  productId: string,
  placement: OfferPlacement,
): Promise<{ offer: BaseOffer; sold: Omit<LastChanceOffer, "total_if_added"> } | null> {
  if (placement === "last_chance") {
    const deal = offers.find((o) => o.kind === "deal" && o.last_chance?.product_id === productId);
    if (!deal?.last_chance || !deal.offer_id) return null;
    if (!(await mainOfferDeclined(svc, order.id, deal.offer_id))) return null;
    return { offer: deal, sold: deal.last_chance };
  }
  const offer = offers.find((o) => o.product_id === productId);
  return offer ? { offer, sold: offer } : null;
}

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
    const base = offerable(order) ? await loadOffers(svc, order) : [];
    const offers = withTotals(order, tenant, base);
    // The page opens on the first offer: that one was shown.
    if (base[0]) await recordOfferEvents(svc, offerEvent(order, base[0], "after_order", "shown"));
    return NextResponse.json({
      success: true,
      offers,
      order_total: orderTotal(order.price, order.deliveryFee),
      // The deal page runs its countdown against this, not the phone's clock.
      server_now: Date.now(),
    });
  } catch (e) {
    if (!(e instanceof UpsellReadError || e instanceof DealReadError || e instanceof VariantReadError)) throw e;
    console.error("[upsell] GET", e.message);
    return unavailable();
  }
}

/** The deal step for this order is over (a yes landed, or the shopper's
 *  final no): send the WhatsApp confirmation now instead of at the end of
 *  the window. The held message still arrives later and finds the order
 *  already confirmed (the platform's one-send claim). */
const settleDealStep = (order: OwnedOrder) =>
  queueOrderConfirmation({ id: order.id, tenantId: order.tenantId }, { holdSeconds: 0, dealSettled: true });

export async function POST(req: Request, { params }: Ctx): Promise<NextResponse> {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return notFound();

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = actionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Invalid body" }, { status: 400 });
  }

  const tenantId = provenTenant(req, id);
  if (!tenantId) return notFound();

  const svc = createSupabaseServiceClient();
  try {
    const [order, tenant] = await Promise.all([loadOrder(svc, id, tenantId), loadTenant(svc, tenantId)]);
    if (!order || !tenant || tenantOrderBlock(tenant)) return notFound();

    if ("declined" in parsed.data) {
      const deal = offerable(order) ? (await loadOffers(svc, order)).find((o) => o.kind === "deal") : undefined;
      if (parsed.data.step === "main") {
        // The no to the main deal. With a last chance the step goes on (its
        // screen is now shown); without one this no is the final one.
        if (deal) {
          await recordOfferEvents(svc, [
            ...offerEvent(order, deal, "after_order", "declined"),
            ...(deal.last_chance ? offerEvent(order, deal, "last_chance", "shown") : []),
          ]);
        }
        if (deal?.last_chance) return NextResponse.json({ success: true, last_chance: true });
      } else if (deal) {
        const sawLast = deal.last_chance !== null && deal.offer_id !== null && (await mainOfferDeclined(svc, order.id, deal.offer_id));
        await recordOfferEvents(svc, offerEvent(order, deal, sawLast ? "last_chance" : "after_order", "declined"));
      }
      settleDealStep(order);
      return NextResponse.json({ success: true });
    }
    const productId = parsed.data.product_id;
    const placement: OfferPlacement = parsed.data.placement ?? "after_order";

    // Idempotent: a double tap, or a retry after a lost response, finds the
    // add-on already on the order and reports the order as it stands rather
    // than appending a second one.
    if (order.lines.some((l) => l.product_id === productId)) return alreadyAdded(order);
    if (!offerable(order)) {
      return NextResponse.json({ success: false, error: "Offer not available" }, { status: 409 });
    }

    // Re-derive eligibility and price HERE. The GET response is a suggestion;
    // this is the only place the number that lands on the order is decided.
    const offers = await loadOffers(svc, order);
    const chosen = await pickOffer(svc, order, offers, productId, placement);
    if (!chosen) {
      return NextResponse.json({ success: false, error: "Offer not available" }, { status: 409 });
    }
    const { offer, sold } = chosen;

    // Snapshotted like a checkout line (photo and chip colour for the orders
    // page), and marked with where it came from (one mark the orders page,
    // the counts and the one-add-on rule all read).
    const mark: OfferLineMark | null = offer.offer_id
      ? { source: offer.kind, id: offer.offer_id, placement, name: offer.offer_name }
      : null;
    const line = {
      product_id: sold.product_id,
      variant_id: null,
      name: sold.name,
      variant_name: null,
      price: sold.offer_price,
      quantity: 1,
      ...(sold.image_url ? { image_url: sold.image_url } : {}),
      ...(sold.tag_color ? { tag_color: sold.tag_color } : {}),
      added_after_order: offer.kind === "deal" ? "post_purchase_deal" : "post_purchase_bump",
      ...(mark ? { offer: mark } : {}),
    };
    const next = afterAdding(order, tenant, sold);

    // post_purchase_append_line (migration 20261206193926) appends the line
    // only on the version read above, while the order is still `new`: if
    // anything changed the order since, nothing matches and nothing lands on
    // top of that change. It also names the store as the actor in the
    // order's activity feed. Inventory: `new` maps to the CLOSED phase
    // (inv_phase), so this reserves nothing now; the move to `confirmed`
    // applies inv_apply to every line, the add-on included.
    const { data: rows, error: updateErr } = await svc.rpc("post_purchase_append_line", {
      _order_id: order.id,
      _tenant_id: order.tenantId,
      _version: order.version,
      _line: line,
      _price: next.price,
      _delivery_fee: next.deliveryFee,
    });
    if (updateErr) {
      console.error("[upsell] POST append failed", updateErr.message);
      return unavailable();
    }
    const updated = rows?.[0];
    if (!updated) {
      // Lost a race. If the race was this same add-on (a concurrent double
      // submit), that is success; anything else changed the order under us.
      const current = await loadOrder(svc, id, tenantId);
      if (current?.lines.some((l) => l.product_id === productId)) return alreadyAdded(current);
      return NextResponse.json({ success: false, error: "Order changed" }, { status: 409 });
    }

    settleDealStep(order);
    await recordOfferEvents(svc, offerEvent(order, offer, placement, "taken"));
    const deliveryFee = Number(updated.delivery_fee) || 0;
    return NextResponse.json({
      success: true,
      offer_price: sold.offer_price,
      total: orderTotal(Number(updated.price) || 0, deliveryFee),
      // The thank-you receipt redraws its delivery line from this.
      delivery_fee: deliveryFee,
    });
  } catch (e) {
    if (!(e instanceof UpsellReadError || e instanceof DealReadError || e instanceof VariantReadError)) throw e;
    console.error("[upsell] POST", e.message);
    return unavailable();
  }
}
