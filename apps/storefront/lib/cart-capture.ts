// =====================================================================
// Keep a shopper's cart as a lead (abandoned_carts)
// =====================================================================
// Two callers: the capture beacon (/api/cart/abandoned) while the shopper
// fills an order form, and the checkout when it must refuse the order
// because the shop is locked or paused, so the merchant can still call them.
//
// Everything stored is decided here, never by the caller's request:
//   * every line must be one of the store's orderable products, by the
//     checkout's own rule (lib/catalogue-line); its name and price come from
//     the catalogue, at the price this shopper pays (lib/shopper-price and
//     the quantity breaks), because the cart may become an order.
//   * volume is bounded per IP and per (store, phone). This fails closed: a
//     row here can later drive a WhatsApp to that number, and when the
//     limiter cannot answer, the database behind it cannot either.
//   * what a capture does to an existing (store, phone) row is decided
//     atomically in SQL (capture_storefront_cart).
// =====================================================================

import { createHash } from "node:crypto";
import {
  IRAQ_GOVERNORATES,
  cartItemsSubtotal,
  offerBasketDiscount,
  priceOrderLines,
  toOmsGovernorateCode,
  type AbandonedCartItem,
  type GovernorateCode,
  type GovernorateShippingConfig,
  type LiveOffers,
  type LocaleCode,
  type PriceTier,
} from "@scheniders/shared";
import { consentVersion } from "@scheniders/shared/consent-version";
import { catalogueUnitPrice, type CatalogueVariant } from "@/lib/catalogue-line";
import { DUPLICATE_ORDER_WINDOW_MINUTES } from "@/lib/order-duplicate-guard";
import { currentVisitorKey, runningPriceTestsFresh, visitorPrices } from "@/lib/price-tests";
import { clientIp, consumeRateLimit, type RateLimitResult } from "@/lib/rate-limit";
import { basketDeliveryFee, shopperProduct, shopperVariant } from "@/lib/shopper-price";
import { visitorOffers } from "@/lib/offer-key";
import { liveOffersFresh } from "@/lib/store-offers";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { readOrFailure } from "@/lib/transient-db-error";
import { productsSoldByVariant, VariantReadError } from "@/lib/variant-products";

/** A shopper editing the form beacons a handful of times. The per-IP cap is
 *  loose because Iraqi carriers put many shoppers behind one CGNAT address. */
const CAPTURE_WINDOW_SECONDS = 600;
const CAPTURE_LIMIT_PER_IP = 120;
const CAPTURE_LIMIT_PER_PHONE = 20;

/** A capture landing this soon after an order recovered the row is a late
 *  beacon from that same visit, and leaves the recovery as it is. Later, it
 *  is a new abandonment and reopens the row. The same window inside which a
 *  repeat order from this phone counts as the order just placed. */
const CAPTURE_REOPEN_AFTER_SECONDS = DUPLICATE_ORDER_WINDOW_MINUTES * 60;

export interface CaptureItem {
  product_id: string;
  variant_id?: string | null;
  quantity: number;
}

export interface CartCapture {
  /** Already normalised to 07XXXXXXXXX. */
  phone: string;
  items: readonly CaptureItem[];
  governorate?: GovernorateCode;
  locale?: LocaleCode;
  consentText?: string;
  customerName?: string;
  address?: string;
}

export type CaptureOutcome =
  | { kind: "stored" }
  /** An order recovered this phone's cart moments ago: left as it is. */
  | { kind: "recovered" }
  /** None of the lines is an orderable product of this store. */
  | { kind: "no_items" }
  | { kind: "limited"; retryAfterSeconds: number }
  | { kind: "failed" };

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/** One stored line: the shared AbandonedCartItem shape the platform reads
 *  back. A type alias, not the interface itself, because only an object
 *  type literal is assignable to the jsonb `items` column's `Json` type
 *  (an interface has no implicit index signature, so `AbandonedCartItem[]`
 *  is rejected there). */
type CaptureLine = {
  product_id: AbandonedCartItem["product_id"];
  variant_id: string | null;
  name: AbandonedCartItem["name"];
  quantity: AbandonedCartItem["quantity"];
  price: AbandonedCartItem["price"];
};

/** Seconds to wait when the IP or the (store, phone) bucket is exhausted,
 *  else null. The phone key is an unsalted hash: it keeps the number out of
 *  the key as written, but over ~10^8 Iraqi mobiles it is reversible. It is
 *  no more sensitive than abandoned_carts.phone in the same database. */
async function captureRateLimited(headers: Headers, tenantId: string, phone: string): Promise<number | null> {
  const phoneKey = createHash("sha256").update(`${tenantId}:${phone}`).digest("hex").slice(0, 32);
  // A request with no forwarded address (off the edge) shares one "unknown"
  // bucket, so the per-IP limit always applies.
  const ip = clientIp(headers);
  const mode = "fail-closed";
  const checks: RateLimitResult[] = await Promise.all([
    consumeRateLimit(`cart-capture:ip:${ip}`, CAPTURE_LIMIT_PER_IP, CAPTURE_WINDOW_SECONDS, mode),
    consumeRateLimit(`cart-capture:phone:${phoneKey}`, CAPTURE_LIMIT_PER_PHONE, CAPTURE_WINDOW_SECONDS, mode),
  ]);
  const blocked = checks.filter((c) => !c.allowed);
  if (blocked.length === 0) return null;
  return Math.max(1, ...blocked.map((c) => c.retryAfterSeconds));
}

/** The lines that are this store's orderable products, named from the
 *  catalogue and priced as the checkout prices them: this visitor's test
 *  price, the shop's plain price offers, then the quantity break. A repeated
 *  product + variant keeps its first line only, as the checkout refuses
 *  repeats. Null when a read failed: a lead with a wrong price would have
 *  staff quote more than the shopper saw. Rescued carts are not counted in a
 *  price test's report: there is no order yet to tag, and a staff call is
 *  not the price working on its own. */
async function catalogueLines(
  svc: ServiceClient,
  tenantId: string,
  items: readonly CaptureItem[],
  now: Date,
): Promise<{ lines: CaptureLine[]; offers: LiveOffers; visitorKey: string | undefined } | null> {
  const productIds = Array.from(new Set(items.map((i) => i.product_id)));
  const variantIds = items.map((i) => i.variant_id).filter((v): v is string => typeof v === "string");
  const [productsRead, soldByVariant, variantsRead, tiersRead, priceTests, offers, visitorKey] = await Promise.all([
    svc
      .from("products")
      .select("id, name, price, website_price, status, is_visible, is_archived, is_supply")
      .in("id", productIds)
      .eq("tenant_id", tenantId),
    productsSoldByVariant(svc, tenantId, productIds).then(
      (ids) => ({ ids, failure: null }),
      (failure: unknown) => {
        if (!(failure instanceof VariantReadError)) throw failure;
        return { ids: null, failure };
      },
    ),
    variantIds.length > 0
      ? svc
          .from("product_variants")
          .select("id, product_id, price, is_enabled")
          .in("id", variantIds)
          .eq("tenant_id", tenantId)
      : null,
    svc
      .from("product_tiered_pricing")
      .select("product_id, min_quantity, max_quantity, price")
      .in("product_id", productIds)
      .eq("tenant_id", tenantId),
    readOrFailure(runningPriceTestsFresh(tenantId)),
    readOrFailure(visitorOffers(tenantId).then((visitor) => liveOffersFresh(tenantId, visitor))),
    currentVisitorKey(),
  ]);
  const failure =
    productsRead.error ??
    soldByVariant.failure ??
    variantsRead?.error ??
    tiersRead.error ??
    priceTests.failure ??
    offers.failure;
  if (
    failure ||
    !productsRead.data ||
    !tiersRead.data ||
    soldByVariant.ids === null ||
    priceTests.value === null ||
    offers.value === null
  ) {
    console.error("[cart-capture] catalogue read failed:", failure?.message);
    return null;
  }

  const live = offers.value;
  const testPrices = visitorPrices(priceTests.value, visitorKey);
  const products = new Map(productsRead.data.map((p) => [p.id, shopperProduct(p, testPrices, live, now).product]));
  const variants = new Map<string, CatalogueVariant>(
    (variantsRead?.data ?? []).map((v) => [v.id, shopperVariant(v, live, now).variant]),
  );
  const tiers = new Map<string, PriceTier[]>();
  for (const row of tiersRead.data) {
    const list = tiers.get(row.product_id) ?? [];
    list.push({ min_quantity: row.min_quantity, max_quantity: row.max_quantity, price: Number(row.price) });
    tiers.set(row.product_id, list);
  }

  const kept: Array<{ item: CaptureItem; name: string; unitPrice: number }> = [];
  const seen = new Set<string>();
  for (const item of items) {
    const lineKey = `${item.product_id}:${item.variant_id ?? ""}`;
    if (seen.has(lineKey)) continue;
    const product = products.get(item.product_id);
    const unitPrice = catalogueUnitPrice(item, product, variants, soldByVariant.ids);
    if (product === undefined || unitPrice === null) continue;
    seen.add(lineKey);
    kept.push({ item, name: product.name, unitPrice });
  }
  const prices = priceOrderLines(
    kept.map(({ item, unitPrice }) => ({
      productId: item.product_id,
      basePrice: unitPrice,
      quantity: item.quantity,
      shownPrice: unitPrice,
      tiers: tiers.get(item.product_id),
    })),
    null,
  );
  return {
    lines: kept.map(({ item, name }, idx) => ({
      product_id: item.product_id,
      variant_id: item.variant_id ?? null,
      name,
      quantity: item.quantity,
      price: prices[idx],
    })),
    offers: live,
    visitorKey,
  };
}

/** Store (or refresh) this phone's cart. Never throws for a failed read or
 *  write: it is logged and the outcome says so. */
export async function captureCart(
  headers: Headers,
  store: { id: string; shipping: GovernorateShippingConfig | null | undefined },
  capture: CartCapture,
): Promise<CaptureOutcome> {
  const { phone, governorate } = capture;
  const limited = await captureRateLimited(headers, store.id, phone);
  if (limited !== null) return { kind: "limited", retryAfterSeconds: limited };

  const svc = createSupabaseServiceClient();
  const now = new Date();
  const priced = await catalogueLines(svc, store.id, capture.items, now);
  if (priced === null) return { kind: "failed" };
  const { lines, offers, visitorKey } = priced;
  if (lines.length === 0) return { kind: "no_items" };

  const offerLines = lines.map((l) => ({ productId: l.product_id, unitPrice: l.price, quantity: l.quantity }));
  // The shop's basket offers ("10% from 50,000"), as the checkout takes them off.
  const discount = offerBasketDiscount(offers, offerLines, governorate, now).amount;
  // The fee the shopper was shown, once they picked a governorate: the order
  // this cart may become is collected with it. Unknown before that.
  const deliveryFee = governorate
    ? basketDeliveryFee(
        offerLines,
        store.shipping,
        governorate,
        offers,
        now,
      ).fee
    : null;
  // The city is the governorate's label, as the order form posts it on a
  // real order.
  const city = governorate ? IRAQ_GOVERNORATES.find((g) => g.code === governorate)?.name : undefined;

  // The function keeps an open row's reminder, earlier consent, governorate,
  // locale, name, city and address when this capture has none; leaves a row
  // an order recovered moments ago untouched; and reopens one recovered
  // longer ago as a fresh capture. Absent optionals are omitted, not null.
  // After a few idle minutes the database turns the capture into an
  // abandoned-checkout order (promote_abandoned_carts).
  const { data: written, error } = await svc.rpc("capture_storefront_cart", {
    _tenant_id: store.id,
    _phone: phone,
    _items: lines,
    _subtotal_iqd: cartItemsSubtotal(lines) - discount,
    _discount_iqd: discount,
    _reopen_after_seconds: CAPTURE_REOPEN_AFTER_SECONDS,
    // Stored as the OMS/Prime code; the cart becomes an order with it.
    ...(governorate ? { _governorate: toOmsGovernorateCode(governorate) } : {}),
    ...(capture.locale ? { _locale: capture.locale } : {}),
    ...(capture.consentText ? { _consent_text_version: consentVersion(capture.consentText) } : {}),
    ...(capture.customerName ? { _customer_name: capture.customerName } : {}),
    ...(city ? { _city: city } : {}),
    ...(capture.address ? { _address: capture.address } : {}),
    // A corrected number replaces what this browser left under the first one.
    ...(visitorKey ? { _visitor_key: visitorKey } : {}),
    ...(deliveryFee !== null ? { _delivery_fee_iqd: deliveryFee } : {}),
  });
  if (error) {
    console.error("[cart-capture] write failed:", error);
    return { kind: "failed" };
  }
  return { kind: written === false ? "recovered" : "stored" };
}

/** This phone ordered: its open cart leaves the team's list and no reminder
 *  goes out for it. What the same visit left under a number the shopper
 *  corrected is no lead either. A failed write costs only that, never the
 *  order. */
export async function markCartRecovered(
  svc: ReturnType<typeof createSupabaseServiceClient>,
  { tenantId, phone, visitorKey, orderId }: {
    tenantId: string;
    phone: string;
    visitorKey: string | undefined;
    orderId: string | null;
  },
): Promise<void> {
  const [recovered, dropped] = await Promise.all([
    svc
      .from("abandoned_carts")
      .update({ recovered_at: new Date().toISOString() })
      .eq("tenant_id", tenantId)
      .eq("phone", phone)
      .is("recovered_at", null),
    visitorKey
      ? svc.rpc("drop_visit_carts", { _tenant_id: tenantId, _visitor_key: visitorKey, _keep_phone: phone })
      : null,
  ]);
  const order = orderId ?? "(no id)";
  if (recovered.error) {
    console.error(`[cart-capture] could not mark abandoned cart recovered for order ${order}:`, recovered.error);
  }
  if (dropped?.error) {
    console.error(`[cart-capture] could not drop the visit's other carts for order ${order}:`, dropped.error);
  }
}
