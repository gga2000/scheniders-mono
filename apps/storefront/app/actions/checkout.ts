"use server";

import { cookies, headers } from "next/headers";
import {
  offerInDates,
  offerBasketDiscount,
  offerIsLive,
  keyRule,
  computeDiscount,
  findActiveDiscount,
  discountCodeKey,
  discountRedemption,
  stackDiscounts,
  computeBundleDiscounts,
  computePointsRedemption,
  resolveTierPrice,
  computeReferralDiscount,
  stampCodRisk,
  normalizeReferralCode,
  normalizeIraqiMobile,
  priceOrderLinesWithBumps,
  hasOfferLine,
  resolveFreeGift,
  qualifiesForFreeGift,
  type PriceTier,
  type OrderBumpOffer,
  toOmsGovernorateCode,
  formatIqdNumber,
} from "@scheniders/shared";
import type { StoreConfigV2, AnalyticsConfig, BoxPieceRow } from "@scheniders/shared";
import { GIFT_WRAP_LINE_KEY, boxLineKey, checkBoxLine, findDeliveryOption, giftWrapPrice, normalizeGiftMessage, parseDeliverySchedule, productSoldBy } from "@scheniders/shared";
import { AD_ATTRIBUTION_COOKIE, deserializeAdAttribution } from "@scheniders/shared/ad-attribution";
import { isTenantOwnNumber, resolveTenantWhatsapp } from "@scheniders/sections/helpers/whatsapp";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { sendPurchaseCapi } from "@/lib/capi";
import { capiRequestContext } from "@/lib/capi-context";
import { withCapiKeys } from "@/lib/capi-config";
import { after } from "next/server";
import { isDraftViewRequest } from "@/lib/draft-view";
import { captureCart } from "@/lib/cart-capture";
import { basketDeliveryFee, shopperProduct, shopperVariant, type PlainOfferHit } from "@/lib/shopper-price";
import { BILLING_PAUSED_HINT, billingPausedMessage, orderPauseMessage, tenantOrderBlock, type TenantOrderGateRow } from "@/lib/tenant-order-gate";
import { productsSoldByVariant, VariantReadError } from "@/lib/variant-products";
import { catalogueUnitPrice } from "@/lib/catalogue-line";
import { signUpsellProof, upsellProofSecret } from "@/lib/order-upsell-proof";
import { isTransientDbError, readOrFailure } from "@/lib/transient-db-error";
import { storefrontAvailable } from "@/lib/storefront-stock";
import { DUPLICATE_ORDER_WINDOW_MINUTES, isDuplicateGuardRow, recordStoppedRepeat } from "@/lib/order-duplicate-guard";
import { queueOrderConfirmation } from "@/lib/order-confirmation-queue";
import { DEAL_COLUMNS, dealHoldMinutes, dealHoldSeconds, dealsOpenAtCheckout, thankYouPageShowsOffers } from "@/lib/post-purchase-deals";
import { readStoreOffersOnStrict } from "@/lib/offer-gate";
import { currentVisitorKey, runningPriceTestsFresh, visitorPrices } from "@/lib/price-tests";
import { liveOffersFresh, withCoupon } from "@/lib/store-offers";
import { visitorOffers } from "@/lib/offer-key";
import { offerRefusal, OFFER_ENDED_MESSAGE, type OfferRefusal } from "@/lib/offer-refusal";
import { recordPriceTestOrder } from "@/lib/price-test-events";
import { recordOfferEvents, type OfferEvent } from "@/lib/offer-events";
import { orderOfferRows, recordCodeSaving, type LineOfferHit } from "@/lib/order-offers";
import { checkoutRateLimited, countPlacedOrder } from "@/lib/checkout-rate-limit";
import { checkoutIsBot } from "@/lib/checkout-bot-check";
import { submitCheckoutPayloadSchema, type SubmitCheckoutPayload } from "@/lib/checkout-payload";
import { clientIp } from "@/lib/rate-limit";
import { verifyLoyaltyProof } from "@/lib/loyalty-proof";
import { couponLimitRefusal, type CouponRefusalReason } from "@/lib/coupon-limits";
import { REFERRAL_NOT_ELIGIBLE_MESSAGE, referralRefused } from "@/lib/referral-refusal";
import { countPriceListOrder, visitorPriceList } from "@/lib/price-list";
import { CREDIT_CHANGED_MESSAGE, CREDIT_UNREAD_MESSAGE, creditChanged, readCustomerCredit } from "@/lib/customer-credit";

type CheckoutItem = SubmitCheckoutPayload["items"][number];

/** EC24: why a specific cart line couldn't be ordered, so the client can act
 *  (remove it / update its price) instead of dead-ending on a generic error. */
export type CheckoutIssueReason =
  | "unavailable" // archived / hidden / deleted / supply / sold out / bad variant
  | "price_changed" // merchant repriced since add-to-cart
  | "invalid_quantity";

export interface CheckoutIssue {
  product_id: string;
  variant_id: string | null;
  reason: CheckoutIssueReason;
  /** For `price_changed`: the new server price (IQD). */
  new_price?: number;
  /** A box line: which of the product's boxes (its contents key); a
   *  wrapped line: `GIFT_WRAP_LINE_KEY`. */
  line_key?: string;
}

/** The cart's key for a line: a box's contents, or wrapped. */
function clientLineKey(i: { product_id: string; box_pieces?: string[]; gift_wrap?: boolean }): string | undefined {
  if (i.box_pieces) return boxLineKey(i.product_id, i.box_pieces);
  return i.gift_wrap === true ? GIFT_WRAP_LINE_KEY : undefined;
}

/** What the order comes to now, in IQD. */
export interface CheckoutTotal {
  total: number;
  /** The goods after every discount, part of `total`. */
  goods: number;
  /** The delivery fee, part of `total`. */
  deliveryFee: number;
  /** The coupon the form sent no longer gives a discount. */
  couponEnded?: boolean;
}

interface SubmitCheckoutResult {
  success: boolean;
  orderId?: string;
  orderNumber?: string;
  error?: string;
  total?: number;
  /** The delivery fee recorded on the order (IQD), part of `total`, so the
   *  thank-you receipt can show it on its own line. */
  deliveryFee?: number;
  /** Discount engine: the applied coupon, so the client can confirm/recap it. */
  discount?: { code: string; amount: number };
  /** The sorry credit that came off this order (IQD), so the receipt can name it. */
  credit?: number;
  /** The store is not taking new orders right now (locked for billing, or
   *  paused by an admin): retrying will not help. The shopper's cart is kept
   *  for the merchant (lib/cart-capture). */
  paused?: boolean;
  /** With `paused`: the store's WhatsApp, for a form that writes the line
   *  itself (`error` is Arabic). */
  storeWhatsapp?: string;
  /** The order costs more than the form showed, and nothing was placed: the
   *  numbers to show. The same order sent again with this total as
   *  `shownTotal` is placed. */
  totalChanged?: CheckoutTotal;
  /** The coupon's use limit refused the order (lib/coupon-limits) and nothing
   *  was placed: this phone already used the code, or the code has no uses
   *  left. The shopper removes the code to order without the discount. */
  couponRefused?: CouponRefusalReason;
  /** An offer or a code the page counted into its total no longer holds, and
   *  nothing was placed: the route drops it from this browser and the page
   *  asks for the prices that hold now, never charging more than was shown. */
  offersChanged?: true;
  /** What the route drops: these offers, and the shopper's code. */
  dropOffers?: Pick<OfferRefusal, "offerIds" | "key">;
  /** The points could not pay for the discount the shopper was shown (spent
   *  a moment ago on another order), so nothing was placed: the form takes
   *  them off, shows the new total, and the shopper confirms it. */
  pointsRefused?: true;
  /** EC24: populated on a validation failure so the client can self-heal. */
  issues?: CheckoutIssue[];
  /** Proof that the receiving browser placed this order, for the thank-you
   *  page's post-purchase offer (see lib/order-upsell-proof). Only the
   *  response that created the order carries it. */
  upsellToken?: string;
  /** This order qualifies for one of the store's post-purchase deals: the
   *  thank-you page opens covered until the deal is on screen. A hint only;
   *  the upsell route decides what is offered. */
  dealPending?: boolean;
  /** Set when the checkout rate limit refused the order (seconds to wait). */
  retryAfterSeconds?: number;
  /** EC17: this answers an order the same idempotency key already placed, so
   *  callers must not record its side effects (funnel purchase) again. */
  replayed?: boolean;
  /** The failure is the platform's (a read or write that did not complete),
   *  not the order's: the same request — same idempotency key — may succeed
   *  when sent again. The route answers it with 503 instead of 422. */
  retryable?: boolean;
  /** Soft duplicate guard: this phone placed the same order (same lines,
   *  same governorate) minutes ago, and no new order was created. Always with `replayed`, and
   *  with no order id or number — a phone and a product are not proof of
   *  being that buyer, and an order number plus the phone opens /track. */
  duplicate?: boolean;
}

const POINTS_REFUSED: SubmitCheckoutResult = {
  success: false,
  error: "نقاطك تغيّرت وما تكفي للخصم. راجع المجموع وأكّد الطلب مرة ثانية.",
  pointsRefused: true,
};

/** The answer for an order this idempotency key already placed: what was
 *  recorded, with none of a new order's side effects. */
function replayResult(row: {
  id: string;
  order_id: string | null;
  price: number | null;
  delivery_fee: number | null;
}): SubmitCheckoutResult {
  // `price` is stored net of the discount, so the courier collects
  // price + delivery (apps/platform/lib/order-money.ts computeCodAmount).
  return {
    success: true,
    orderId: row.id,
    orderNumber: row.order_id ?? undefined,
    total: (Number(row.price) || 0) + (Number(row.delivery_fee) || 0),
    deliveryFee: Number(row.delivery_fee) || 0,
    replayed: true,
  };
}

/** create_order_atomic flags a replay once migration
 *  20261017120000_create_order_atomic_reports_idempotent_replay is applied;
 *  before that the key is simply absent. */
function isReplayRow(row: Record<string, unknown> | null): boolean {
  return row?.idempotent_replay === true;
}

/** An order this submission had already placed (a resend whose first answer
 *  was lost), or the one the duplicate guard matched: hand it to the
 *  confirmation queue when its WhatsApp was never sent, because the call that
 *  placed it may have ended before doing so. Sending twice is impossible:
 *  QStash drops a second message for one order, and the platform sends only
 *  for the delivery that claims `confirmation_dispatched_at`. The staff alert
 *  goes out with that same claim. Everything else the order needs was saved
 *  in the transaction that placed it (create_storefront_order). */
function queueMissedConfirmation(
  order: { id?: unknown; status?: unknown; is_test?: unknown; confirmation_dispatched_at?: unknown },
  tenantId: string,
): void {
  if (typeof order.id !== "string") return;
  if (order.status !== "new" || order.is_test !== false || order.confirmation_dispatched_at !== null) return;
  queueOrderConfirmation({ id: order.id, tenantId }, { holdSeconds: 0 });
}

/** The points balance moved between the checkout's read and the spend. */
function pointsRefused(error: { message?: string } | null): boolean {
  return error?.message?.includes("insufficient_points") === true;
}

const REDEMPTION_NEEDS_PROOF =
  "حتى تستعمل نقاطك، اكتب رقم طلب سابق وصلك على نفس الرقم، أو كمّل طلبك بدون نقاط.";

/** Why a points redemption is refused, or null when the phone is proven the
 *  shopper's by a previous order of this store (lib/loyalty-proof). */
async function loyaltyRedemptionRefusal(
  tenantId: string,
  phone: string,
  orderNumber: string | undefined,
): Promise<string | null> {
  if (!orderNumber) return REDEMPTION_NEEDS_PROOF;
  const proof = await verifyLoyaltyProof({
    tenantId,
    phone,
    orderNumber,
    ip: clientIp(await headers()),
  });
  switch (proof.kind) {
    case "owned":
      return null;
    case "not_owned":
      return REDEMPTION_NEEDS_PROOF;
    case "rate_limited":
      return proof.window === "day"
        ? "جرّبت هواية مرات اليوم. جرّب مرة ثانية باجر، أو كمّل طلبك بدون النقاط."
        : "جرّبت هواية مرات. انتظر شوية وجرّب مرة ثانية.";
    case "unavailable":
      return "ما كدرنا نتأكد من نقاطك. جرّب مرة ثانية.";
  }
}

/**
 * Creates an order in the platform DB via the create_storefront_order RPC —
 * create_order_atomic, unchanged, behind the soft duplicate guard — using the
 * service role client.
 *
 * This is an exported server action, which Next.js serves as a public HTTP
 * endpoint: any client can call it with any argument. The argument is
 * therefore validated in full here, and every amount is re-derived from the
 * database.
 *
 * Mirrors the order shape used by `hooks/use-order-crud.ts` in the platform repo.
 */
/**
 * The order form's add-on counts for a new order (offer_events): "shown"
 * when the form's box was on screen, which the form says and this checks (a
 * live bump of a product in this order), and "taken" for the line priced at
 * a bump. A taken add-on was shown too.
 */
function formOfferEvents(
  tenantId: string,
  orderId: string,
  shownBumpId: string | undefined,
  bumps: readonly OrderBumpOffer[],
  items: ReadonlyArray<{ product_id: string; price: number; offer?: { id: string } }>,
): OfferEvent[] {
  const inOrder = new Set(items.map((i) => i.product_id));
  const event = (bump: OrderBumpOffer, kind: OfferEvent["event"], price: number | null): OfferEvent[] =>
    bump.id
      ? [
          {
            tenant_id: tenantId,
            order_id: orderId,
            source: "bump",
            offer_id: bump.id,
            product_id: bump.bump_product_id,
            placement: "form",
            event: kind,
            price,
          },
        ]
      : [];
  const shown = bumps.find((b) => b.id === shownBumpId && b.is_active !== false && inOrder.has(b.product_id));
  const taken = items.flatMap((item) => {
    const bump = item.offer ? bumps.find((b) => b.id === item.offer?.id) : undefined;
    return bump ? [{ bump, price: item.price }] : [];
  });
  return [
    ...(shown ? event(shown, "shown", null) : []),
    ...taken.flatMap(({ bump, price }) => [
      ...(bump.id === shown?.id ? [] : event(bump, "shown", null)),
      ...event(bump, "taken", price),
    ]),
  ];
}

export async function submitCheckout(
  input: unknown,
): Promise<SubmitCheckoutResult> {
  const parsedPayload = submitCheckoutPayloadSchema.safeParse(input);
  if (!parsedPayload.success) {
    return { success: false, error: "معلومات الطلب مو صحيحة. راجعها وجرّب مرة ثانية." };
  }
  const payload = parsedPayload.data;

  if (payload.items.length === 0) {
    return { success: false, error: "ماكو شي بسلتك." };
  }

  // EC23: COD needs a reachable number. Validate as a real Iraqi mobile and
  // store the canonical 07XXXXXXXXX form — landlines, 0000000000, and
  // punctuation junk (which the old `length >= 10` check let through) become
  // unconfirmable, undeliverable orders.
  const phone = normalizeIraqiMobile(payload.customer.phone);
  if (!phone) {
    return { success: false, error: "رقم الموبايل مو صحيح." };
  }
  // Same rule for the optional second number the courier tries.
  const altPhone = payload.customer.alt_phone
    ? normalizeIraqiMobile(payload.customer.alt_phone)
    : null;
  if (payload.customer.alt_phone && !altPhone) {
    return { success: false, error: "الرقم البديل مو صحيح." };
  }

  // A gift: the customer is the sender (every confirmation goes to them) and
  // the receiver is the courier's contact, so their number must be dialable
  // too. The card is stored as plain text, at most 140 characters.
  let gift: {
    gift_message: string | null;
    gift_anonymous: boolean;
    gift_surprise: boolean;
    recipient_name: string;
    recipient_phone: string;
    payer: "sender" | "recipient";
  } | null = null;
  if (payload.gift) {
    const recipientPhone = normalizeIraqiMobile(payload.gift.recipient_phone);
    if (!recipientPhone) {
      return { success: false, error: "رقم المستلم مو صحيح." };
    }
    const message = normalizeGiftMessage(payload.gift.message);
    gift = {
      gift_message: message || null,
      gift_anonymous: payload.gift.anonymous,
      gift_surprise: payload.gift.surprise,
      recipient_name: payload.gift.recipient_name.trim(),
      recipient_phone: recipientPhone,
      payer: payload.gift.payer,
    };
  }

  // Loyalty redemption needs proof the phone is the shopper's. The phone
  // number alone is not a secret: anyone who knows a customer's number could
  // spend that customer's points as a discount on their own order. The proof
  // is a previous order number of THIS store placed with THIS phone — the
  // check /api/loyalty/balance makes before it shows the balance, re-made here
  // (same lookup_order match, same tenant, same rate-limit buckets) because
  // this action is a public endpoint and the client's word proves nothing.
  // Without it the redemption is refused, before anything is read or written.
  // Earning is unaffected (credited by the database on delivery).
  if (payload.redeemPoints && payload.redeemPoints > 0) {
    const refused = await loyaltyRedemptionRefusal(payload.tenantId, phone, payload.loyaltyOrderNumber);
    if (refused) return { success: false, error: refused };
  }

  const supabase = createSupabaseServiceClient();

  // The three gate reads (the store, an earlier order with this key, the
  // bot verdict) do not depend on each other, so they go out together: one
  // wait instead of three in a row while the shopper watches the button
  // spin. Each answer is still CHECKED in the order below, so every refusal
  // and every replay is exactly what it was when they ran one by one.
  // We pull `restrictions` too, but cast loosely because the shared DB types
  // haven't been regenerated since the column / 'limited' enum value were added.
  const idempotencyKey = payload.idempotencyKey;
  const [tenantRead, existingRead, isBot] = await Promise.all([
    supabase
      .from("tenants")
      .select("id, status, is_prospect, restrictions, contact_phone, store_config, store_config_v2")
      .eq("id", payload.tenantId)
      .maybeSingle(),
    idempotencyKey
      ? supabase
          .from("orders")
          .select("id, order_id, price, delivery_fee, status, is_test, confirmation_dispatched_at")
          .eq("tenant_id", payload.tenantId)
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle()
      : null,
    checkoutIsBot(payload.tenantId),
  ]);
  const { data: tenantRaw, error: tenantErr } = tenantRead;

  if (tenantErr) {
    console.error("[checkout] tenant lookup failed:", tenantErr);
    return { success: false, error: "المتجر مو متاح هسه.", retryable: isTransientDbError(tenantErr) };
  }
  if (!tenantRaw) {
    console.error("[checkout] tenant not found:", payload.tenantId);
    return { success: false, error: "المتجر مو متاح هسه." };
  }

  const tenant = tenantRaw as unknown as TenantOrderGateRow & {
    id: string;
    store_config: { contact?: { whatsapp_number?: string | null } } | null;
    store_config_v2: StoreConfigV2 | null;
  };

  const storeNumber = resolveTenantWhatsapp(tenant)?.trim();
  const storeWhatsapp = storeNumber ? { storeWhatsapp: storeNumber } : {};
  const commerce = tenant.store_config_v2?.commerce;

  // A store that is locked or paused refuses the order, but the shopper has
  // already given everything the merchant needs to call them: it is kept as
  // a cart lead, after the response. The merchant's own draft view is not a
  // shopper.
  const keepRefusedCart = async (): Promise<void> => {
    if (await isDraftViewRequest(tenant.id)) return;
    const requestHeaders = new Headers(await headers());
    after(async () => {
      const outcome = await captureCart(
        requestHeaders,
        { id: tenant.id, shipping: commerce?.shipping },
        {
          phone,
          items: payload.items,
          governorate: payload.customer.governorate_code,
          customerName: payload.customer.customer_name.slice(0, 120),
          address: payload.customer.address_details.slice(0, 300),
        },
      );
      if (outcome.kind === "failed" || outcome.kind === "limited") {
        console.error(`[checkout] refused order's cart not kept (${outcome.kind}), store ${tenant.id}`);
      }
    });
  };

  // EC17 replay: this key already placed an order (the response was lost and
  // the shopper tapped again). Answer with THAT order: no new post-purchase
  // proof, no second CAPI purchase, and its confirmation only if the first
  // call never got to it. Asked before anything can refuse: the order exists,
  // even when the store paused or the delivery window closed meanwhile.
  if (existingRead) {
    const { data: existing, error: existingErr } = existingRead;
    if (existingErr) {
      console.error("[checkout] idempotency lookup failed:", existingErr);
      return { success: false, error: "ما كدرنا نسجّل طلبك. جرّب مرة ثانية.", retryable: isTransientDbError(existingErr) };
    }
    if (existing) {
      queueMissedConfirmation(existing, tenant.id);
      return replayResult(existing);
    }
  }

  // Inactive, or paused by an admin with new orders blocked.
  const blocked = tenantOrderBlock(tenant);
  if (blocked) {
    if (orderPauseMessage(tenant) === null) return { success: false, error: blocked };
    if (!isBot) await keepRefusedCart();
    return { success: false, paused: true, error: blocked, ...storeWhatsapp };
  }

  // The delivery day and window the shopper chose, checked against the
  // store's schedule NOW: a window that closed (the cut-off passed while
  // they filled the form) is refused, never saved. Saved as the window's
  // start on `delivery_slot` and the day on `scheduled_date`.
  let delivery: { date: string; slot: string } | null = null;
  if (payload.delivery) {
    const schedule = parseDeliverySchedule(commerce?.delivery_schedule);
    const option = schedule ? findDeliveryOption(schedule, payload.delivery, new Date()) : null;
    if (!option) {
      return { success: false, error: "موعد التوصيل اللي اخترته ما بقى متوفر. اختار موعد ثاني." };
    }
    delivery = { date: option.date, slot: option.from };
  }

  // Invisible bot check (Vercel BotID): scripted fake orders are refused
  // before they reach the rate limits, stock, WhatsApp or the courier.
  if (isBot) {
    return { success: false, error: "ما كدرنا ندز طلبك. حدّث الصفحة وجرّب مرة ثانية." };
  }

  // F-041: a public endpoint where every call is a real COD order, so it is
  // capped per IP and per phone (lib/checkout-rate-limit). Placed after the
  // replay answer, so a shopper's retry of a placed order is never refused.
  const retryAfterSeconds = await checkoutRateLimited(await headers(), payload.tenantId, phone);
  if (retryAfterSeconds !== null) {
    return {
      success: false,
      error: "اكو طلبات هواية بوقت قصير. جرّب مرة ثانية بعد شوية.",
      retryAfterSeconds,
    };
  }

  // Re-fetch canonical prices from the DB — never trust client-supplied amounts.
  const productIds = Array.from(new Set(payload.items.map((i) => i.product_id)));
  const variantIds = payload.items
    .map((i) => i.variant_id)
    .filter((v): v is string => !!v);
  // The catalogue reads below (products, which ones sell by variant, the
  // variants, price breaks, bumps) only need the order's own ids, so they go
  // out together: one wait instead of five. Each result is checked in the
  // order it always was, so a failed read answers the shopper exactly as before.
  const [productsRead, soldByVariantRead, variantsRead, tiersRead, bumpsRead, dealsRead, offersOnRead, priceTestsRead, visitorKey, liveOffersRead] = await Promise.all([
    supabase
      .from("products")
      .select("id, tenant_id, name, short_name, price, website_price, status, is_visible, is_archived, is_supply, image_url, tag_color, box_slots, box_category_id, sell_unit, unit_step, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out")
      .in("id", productIds)
      .eq("tenant_id", payload.tenantId),
    productsSoldByVariant(supabase, payload.tenantId, productIds).then(
      (ids) => ({ ids, failure: null }),
      (failure: unknown) => ({ ids: null, failure }),
    ),
    variantIds.length > 0
      ? supabase
          .from("product_variants")
          .select("id, product_id, name, price, tenant_id, is_enabled")
          .in("id", variantIds)
          .eq("tenant_id", payload.tenantId)
      : null,
    supabase
      .from("product_tiered_pricing")
      .select("product_id, min_quantity, max_quantity, price")
      .in("product_id", productIds)
      .eq("tenant_id", payload.tenantId),
    supabase
      .from("product_order_bumps")
      .select("id, product_id, bump_product_id, discount_percentage, fixed_price, is_active, starts_at, ends_at")
      .in("product_id", productIds)
      .eq("tenant_id", payload.tenantId),
    // The store's post-purchase deals: whether the thank-you page opens on
    // one (`dealPending`) and how long the WhatsApp confirmation waits. The
    // upsell route decides the deal itself.
    supabase
      .from("post_purchase_offers")
      .select(DEAL_COLUMNS)
      .eq("tenant_id", payload.tenantId)
      .eq("is_active", true),
    // Offers belong to the 25,000 plans and up, and the merchant can pause
    // them: with offers off, no add-on price and no deal (lib/offer-gate).
    readOrFailure(readStoreOffersOnStrict(supabase, payload.tenantId)),
    // Price tests: the price this visitor was shown is the price charged.
    readOrFailure(runningPriceTestsFresh(payload.tenantId)),
    currentVisitorKey(),
    // The offer builder's live offers: plain price offers price the lines,
    // delivery offers the fee, as every page showed them (lib/store-offers).
    // With them, the offer this shopper's code or link opens (lib/offer-key).
    readOrFailure(visitorOffers(payload.tenantId).then((visitor) => liveOffersFresh(payload.tenantId, visitor))),
  ]);
  const { data: products, error: productsErr } = productsRead;

  if (productsErr || !products) {
    console.error("[checkout] product lookup failed:", productsErr);
    return { success: false, error: "ما كدرنا نتأكد من المنتجات. جرّب مرة ثانية.", retryable: isTransientDbError(productsErr) };
  }
  // Whether the store gives offers, its live offers and its price tests set
  // what the page showed. Fail closed like the catalogue: charging without
  // them would cost the shopper more than they were shown.
  const offersFailure = offersOnRead.failure ?? priceTestsRead.failure ?? liveOffersRead.failure;
  if (offersOnRead.value === null || priceTestsRead.value === null || liveOffersRead.value === null) {
    console.error("[checkout]", offersFailure?.message);
    return { success: false, error: "ما كدرنا نتأكد من المنتجات. جرّب مرة ثانية.", retryable: isTransientDbError(offersFailure) };
  }
  const offersOn = offersOnRead.value;
  const priceTests = priceTestsRead.value;
  const liveOffers = withCoupon(liveOffersRead.value, payload.couponCode);
  // The orders page draws each line from the order's own items (photo and
  // chip colour), so they are snapshotted with the order. The free gift adds
  // its own below.
  // A product sold by the kilo or metre (idea 18) also snapshots its unit: the
  // quantity is whole steps of unit_step, and the line must read «1.5 كغم» later.
  const lineLooks = new Map<string, { image_url: string | null; tag_color: string | null; unit?: { unit: string; unit_step: number } }>(
    products.map((p) => {
      const by = productSoldBy(p);
      return [p.id, { image_url: p.image_url, tag_color: p.tag_color, ...(by ? { unit: { unit: by.unit, unit_step: by.step } } : {}) }];
    }),
  );
  // Each product at the price this shopper was shown: their price-test arm,
  // then the shop's plain price offers (lib/shopper-price); the price check
  // below holds the line to it.
  const testPrices = visitorPrices(priceTests, visitorKey);
  const offersNow = new Date();
  // Per product, and per variant with its own price: the offer on one piece,
  // which the order is marked with (lib/order-offers).
  const plainOfferHits = new Map<string, PlainOfferHit | null>();
  const productMap = new Map(
    products.map((p) => {
      const shown = shopperProduct(p, testPrices, liveOffers, offersNow);
      plainOfferHits.set(p.id, shown.hit);
      return [p.id as string, shown.product];
    }),
  );

  // Build-your-own boxes: every piece named by a box line, looked up
  // tenant-scoped. The box's price is its own product price; what is checked
  // here is that the pieces are real, live and from the box's category.
  const pieceIds = Array.from(new Set(payload.items.flatMap((i) => i.box_pieces ?? [])));
  const pieceRows = new Map<string, BoxPieceRow & { name: string }>();
  if (pieceIds.length > 0) {
    // A product is in up to six categories (product_categories), so a piece
    // belongs to the box's category when it is its primary one or one of
    // its memberships, exactly as the storefront lists it.
    const [{ data: pieces, error: piecesErr }, { data: memberships, error: membershipErr }] = await Promise.all([
      supabase
        .from("products")
        .select(
          "id, name, short_name, category_id, box_slots, status, is_visible, is_archived, is_supply, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out",
        )
        .in("id", pieceIds)
        .eq("tenant_id", payload.tenantId),
      supabase
        .from("product_categories")
        .select("product_id, category_id")
        .in("product_id", pieceIds)
        .eq("tenant_id", payload.tenantId),
    ]);
    if (piecesErr || !pieces || membershipErr || !memberships) {
      const err = piecesErr ?? membershipErr;
      console.error("[checkout] box piece lookup failed:", err);
      return { success: false, error: "ما كدرنا نتأكد من المنتجات. جرّب مرة ثانية.", retryable: isTransientDbError(err) };
    }
    const memberOf = new Map<string, string[]>();
    for (const m of memberships) {
      const list = memberOf.get(m.product_id) ?? [];
      list.push(m.category_id);
      memberOf.set(m.product_id, list);
    }
    for (const p of pieces) {
      pieceRows.set(p.id, {
        id: p.id,
        name: p.short_name?.trim() || p.name,
        category_ids: [...(p.category_id ? [p.category_id] : []), ...(memberOf.get(p.id) ?? [])],
        box_slots: p.box_slots,
        orderable: p.status === "active" && p.is_visible !== false && !p.is_archived && !p.is_supply,
        // Sold out exactly as the storefront shows it: the switch or a
        // storefront stock of zero.
        sold_out: storefrontAvailable(p) <= 0,
      });
    }
  }

  type VariantRow = {
    id: string;
    product_id: string;
    name: string | null;
    price: number | null;
    tenant_id: string;
    is_enabled: boolean | null;
  };
  const variantMap = new Map<string, VariantRow>();
  // Products sold by variant: a line for one of them must name an enabled
  // variant (see lib/variant-products).
  if (soldByVariantRead.ids === null) {
    const e = soldByVariantRead.failure;
    if (!(e instanceof VariantReadError)) throw e;
    console.error("[checkout]", e.message);
    // Classified from the failed read's own code (carried by VariantReadError)
    // like every other read here — never assumed transient.
    return { success: false, error: "ما كدرنا نتأكد من المنتجات. جرّب مرة ثانية.", retryable: isTransientDbError(e) };
  }
  const soldByVariant = soldByVariantRead.ids;
  if (variantsRead) {
    const { data: variants, error: variantsErr } = variantsRead;
    if (variantsErr || !variants) {
      console.error("[checkout] variant lookup failed:", variantsErr);
      return { success: false, error: "ما كدرنا نتأكد من المنتجات. جرّب مرة ثانية.", retryable: isTransientDbError(variantsErr) };
    }
    for (const v of variants as VariantRow[]) {
      const shown = shopperVariant(v, liveOffers, offersNow);
      if (shown.hit !== undefined) plainOfferHits.set(v.id, shown.hit);
      variantMap.set(v.id, shown.variant);
    }
  }

  // Quantity price breaks. Read above so the server derives the SAME unit
  // price the product page showed — the price check below rejects any
  // mismatch, so a client-only ladder would bounce every tiered order.
  // Tenant-scoped like everything else; a merchant with no tiers pays for an
  // empty read and nothing changes.
  const tiersByProduct = new Map<string, PriceTier[]>();
  {
    const { data: tierRows, error: tiersErr } = tiersRead;
    if (tiersErr || !tierRows) {
      // Fail closed, like the product lookup above. Pricing at the base
      // instead would tell a shopper who was shown a tier price that their
      // prices "changed" upward when nothing had.
      console.error("[checkout] tier lookup failed:", tiersErr);
      return { success: false, error: "ما كدرنا نتأكد من المنتجات. جرّب مرة ثانية.", retryable: isTransientDbError(tiersErr) };
    }
    for (const row of tierRows) {
      const list = tiersByProduct.get(row.product_id) ?? [];
      list.push({
        min_quantity: row.min_quantity,
        max_quantity: row.max_quantity,
        price: Number(row.price),
      });
      tiersByProduct.set(row.product_id, list);
    }
  }

  // Order bumps. Like tiers, the server derives the discounted price itself:
  // the price check below rejects anything it did not compute. The discount
  // only applies when the bump's PARENT product is in this same order —
  // otherwise the bump price would be a coupon claimable by ordering the
  // add-on on its own. A store whose offers are off (plan or pause) prices
  // every line at full price.
  const bumpOffers: OrderBumpOffer[] = [];
  if (offersOn) {
    const { data: bumpRows, error: bumpsErr } = bumpsRead;
    if (bumpsErr || !bumpRows) {
      // Fail closed, for the same reason as the tier read above.
      console.error("[checkout] bump lookup failed:", bumpsErr);
      return { success: false, error: "ما كدرنا نتأكد من المنتجات. جرّب مرة ثانية.", retryable: isTransientDbError(bumpsErr) };
    }
    for (const row of bumpRows) {
      // Only inside the dates the merchant set on the Offers page.
      if (!offerInDates(row)) continue;
      bumpOffers.push({
        id: row.id,
        product_id: row.product_id,
        bump_product_id: row.bump_product_id,
        discount_percentage: Number(row.discount_percentage),
        fixed_price: row.fixed_price,
        is_active: row.is_active,
      });
    }
  }

  // EC24: validate every line and COLLECT per-item issues (unavailable /
  // repriced / bad quantity) instead of dead-ending on the first one with a
  // generic message — so the client can remove or re-price the offending lines
  // and the shopper isn't stuck in a retry loop.
  const issues: CheckoutIssue[] = [];
  // Lines that passed the per-line checks, with their catalogue base price.
  // Pricing itself is order-level (a bump's discount depends on the other
  // lines), so it runs once over all of them below.
  const candidates: Array<{ item: CheckoutItem; basePrice: number }> = [];
  // A product + variant appears once per order. The cart merges repeats, so
  // a duplicate only comes from a hand-built request — the shape of the
  // "N copies of a one-unit bump line" trick — and is refused, not merged.
  const seenLines = new Set<string>();
  // Gift wrap: the store's own price per unit, or null when it does not
  // wrap (then a wrapped line is priced, and saved, unwrapped).
  const wrapPrice = giftWrapPrice(commerce?.gift_wrap);
  const wrapped = (i: CheckoutItem): boolean => i.gift_wrap === true && !i.box_pieces && wrapPrice !== null;
  const wrapFor = (i: CheckoutItem): number => (wrapped(i) ? (wrapPrice ?? 0) : 0);
  for (const i of payload.items) {
    const boxKey = clientLineKey(i);
    const issue = (reason: CheckoutIssueReason, new_price?: number): void => {
      issues.push({
        product_id: i.product_id,
        variant_id: i.variant_id,
        reason,
        new_price,
        ...(boxKey ? { line_key: boxKey } : {}),
      });
    };
    // Deleted, hidden, draft, archived or supply product; a missing, foreign
    // or disabled variant; no variant for a product sold by variant; or no
    // positive price → not orderable (lib/catalogue-line, the rule the phone
    // capture also files lines by).
    const unitPrice = catalogueUnitPrice(
      i,
      productMap.get(i.product_id),
      variantMap,
      soldByVariant,
    );
    // Sold out as the storefront shows it: a cart or a page from before the
    // merchant closed the product does not reopen it.
    const product = productMap.get(i.product_id);
    if (unitPrice === null || !product || storefrontAvailable(product) <= 0) {
      issue("unavailable");
      continue;
    }
    // A box is bought only full, with live pieces from its own category;
    // and a box product is never bought empty as a plain line.
    if (typeof product.box_slots === "number" || i.box_pieces) {
      const problem = checkBoxLine(
        { id: product.id, box_slots: product.box_slots, box_category_id: product.box_category_id },
        i.box_pieces ?? [],
        pieceRows,
      );
      if (problem) {
        issue("unavailable");
        continue;
      }
    }
    // No more than the merchant's own number for the page, never the real count
    // (lib/storefront-stock).
    const most = Math.min(100, product.storefront_stock ?? 100);
    if (!Number.isInteger(i.quantity) || i.quantity <= 0 || i.quantity > most) {
      issue("invalid_quantity");
      continue;
    }
    const lineKey = `${i.product_id}:${i.variant_id ?? ""}:${boxKey ?? ""}`;
    if (seenLines.has(lineKey)) {
      issue("invalid_quantity");
      continue;
    }
    seenLines.add(lineKey);
    candidates.push({ item: i, basePrice: unitPrice });
  }

  // The quantity break, then an order-bump discount — the one shared rule the
  // cart and the product page also price with (@scheniders/shared
  // line-pricing). A bump discounts one unit of its add-on per order, only
  // beside a full-price parent, and only for a line priced at the bump (an
  // offer the shopper accepted, not a rule: the cart has no bump UI).
  const serverPrices = priceOrderLinesWithBumps(
    candidates.map(({ item, basePrice }) => ({
      productId: item.product_id,
      basePrice,
      quantity: item.quantity,
      // The bump check compares the goods price, so the wrap comes off first.
      shownPrice: item.price - wrapFor(item),
      tiers: tiersByProduct.get(item.product_id),
    })),
    bumpOffers,
  );
  const verifiedItems: CheckoutItem[] = [];
  // The line priced at a bump is the order form's add-on: it is marked on
  // the order (`offer`) and counted for the merchant's Offers page.
  const formAddOns = new Map<CheckoutItem, OrderBumpOffer>();
  // What a plain price offer took off each line, for the Offers page.
  const lineOfferHits: LineOfferHit[] = [];
  candidates.forEach(({ item, basePrice }, idx) => {
    const wrap = wrapFor(item);
    const { price: goodsPrice, bump } = serverPrices[idx];
    const unitPrice = goodsPrice + wrap;
    // Price moved since add-to-cart (or was tampered with) — surface it, don't
    // silently charge a different amount than the shopper saw; they
    // re-confirm at the server's price.
    if (Math.round(item.price) !== Math.round(unitPrice)) {
      issues.push({
        product_id: item.product_id,
        variant_id: item.variant_id,
        reason: "price_changed",
        new_price: unitPrice,
        ...(clientLineKey(item) ? { line_key: clientLineKey(item) } : {}),
      });
      return;
    }
    // Only a line the store really wraps stays marked wrapped.
    const verified = { ...item, price: unitPrice, gift_wrap: wrapped(item) };
    verifiedItems.push(verified);
    if (bump) formAddOns.set(verified, bump);
    const hit = plainOfferHits.get(item.variant_id && plainOfferHits.has(item.variant_id) ? item.variant_id : item.product_id);
    if (hit) {
      // Only what it saved over the price this quantity had without it: a
      // quantity price as low or lower earned nothing for the offer.
      const tiers = tiersByProduct.get(item.product_id);
      const without = resolveTierPrice(tiers, item.quantity, basePrice + hit.perUnit);
      const saved = without - resolveTierPrice(tiers, item.quantity, basePrice);
      if (saved > 0) lineOfferHits.push({ offerId: hit.offerId, perUnit: saved, quantity: item.quantity });
    }
  });

  if (issues.length > 0) {
    const hasPriceChange = issues.some((x) => x.reason === "price_changed");
    return {
      success: false,
      error: hasPriceChange
        ? "تغيّرت أسعار بعض المنتجات. راجع سلتك وأكّد الطلب."
        : "بعض المنتجات بسلتك ما بقت متوفرة وشلناها. راجع سلتك.",
      issues,
    };
  }

  // COD risk signals (read-only, used further down) need only the phone and
  // address, so the read starts here and runs alongside the gift, referral
  // and points reads below. Not before this point: an order the price check
  // refused never looks the buyer up.
  const riskRead = Promise.resolve(
    supabase.rpc("cod_risk_signals", {
      _tenant_id: payload.tenantId,
      _phone: phone,
      _address: payload.customer.address_details,
    }),
  );
  const creditRead = readCustomerCredit(supabase, payload.tenantId, phone);

  // Subtotal of line items (server-verified prices — never the client's).
  const subtotal = verifiedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  // What the shopper is PAYING for, frozen before the server adds anything of
  // its own. The engines that decide what was earned (bundles, delivery) read
  // this, never the final line list: a free gift naming a bundle's product
  // must not complete that bundle and pay out a discount nobody chose.
  const paidItems: readonly CheckoutItem[] = [...verifiedItems];

  // Free gift. Added HERE, by the server, from the verified subtotal — a
  // zero-price line accepted from the client would be a free item anyone
  // could post. The subtotal above excludes the gift by construction (it is
  // appended after), so a free line can never count toward the threshold
  // that earns it.
  const freeGift = resolveFreeGift(commerce?.free_gift);
  if (freeGift.productId && qualifiesForFreeGift(commerce?.free_gift, subtotal)) {
    const giftId = freeGift.productId;
    // Never gift something already being paid for: the shopper would lose a
    // line they chose, or be handed a duplicate.
    const alreadyInOrder = paidItems.some((i) => i.product_id === giftId);
    if (!alreadyInOrder) {
      const { data: gift, error: giftErr } = await supabase
        .from("products")
        .select("id, name, short_name, status, is_visible, is_archived, is_supply, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out, image_url, tag_color")
        .eq("id", giftId)
        .eq("tenant_id", payload.tenantId)
        .maybeSingle();
      if (giftErr) {
        // Fail closed like every other catalogue read here: the storefront
        // promised this shopper a gift, so placing the order without it on a
        // transient error would break that promise silently.
        console.error("[checkout] free gift lookup failed:", giftErr);
        return { success: false, error: "ما كدرنا نتأكد من المنتجات. جرّب مرة ثانية.", retryable: isTransientDbError(giftErr) };
      }
      const giftOrderable =
        gift !== null &&
        gift.status === "active" &&
        !gift.is_archived &&
        gift.is_visible &&
        !gift.is_supply &&
        storefrontAvailable(gift) > 0;
      if (gift && giftOrderable) {
        verifiedItems.push({
          product_id: gift.id,
          variant_id: null,
          name: gift.short_name || gift.name,
          variant_name: null,
          price: 0,
          quantity: 1,
        });
        lineLooks.set(gift.id, { image_url: gift.image_url, tag_color: gift.tag_color });
      }
      // Withdrawn, Draft or out of stock: the order proceeds without it. The
      // shopper loses nothing they paid for.
    }
  }

  // EC2: record the SAME delivery fee the storefront displays + the courier
  // collects (shared source of truth), so the order's recorded total
  // (price + delivery_fee) matches what the customer agreed to pay. Recomputed
  // server-side from the verified subtotal — the client value is never trusted.
  // Per-governorate rates, then the shop's delivery offers (free or cheaper
  // delivery), measured on the lines at the price the shopper pays: the rule
  // every page quoted (lib/shopper-price).
  const delivered = basketDeliveryFee(
    paidItems.map((i) => ({ productId: i.product_id, unitPrice: i.price, quantity: i.quantity })),
    commerce?.shipping,
    payload.customer.governorate_code,
    liveOffers,
    offersNow,
  );
  const deliveryFee = delivered.fee;
  // The shop's conditional price offers ("10% off from 50,000", "each at
  // 25,000 from 2 pieces"): one discount on the goods the shopper pays for,
  // gift wrap left out, measured exactly as the cart and the order form
  // showed it (@scheniders/shared offerBasketDiscount). Taken off first.
  const basketOffer = offerBasketDiscount(
    liveOffers,
    paidItems.map((i) => ({ productId: i.product_id, unitPrice: i.price - wrapFor(i), quantity: i.quantity })),
    payload.customer.governorate_code,
    offersNow,
  );
  // Every offer the page counted into its total must still hold. One that
  // ended or ran out since is said plainly, before anything is spent.
  const openRule = keyRule(liveOffers, offersNow);
  const holding = new Set(liveOffers.rules.filter((rule) => offerIsLive(rule, offersNow) === "live").map((rule) => rule.id));
  if (openRule) holding.add(openRule.id);
  const gone = (payload.offersShown ?? []).filter((id) => !holding.has(id));
  if (gone.length > 0) {
    return { success: false, error: OFFER_ENDED_MESSAGE, offersChanged: true, dropOffers: { offerIds: gone, key: false } };
  }
  // What the shopper's own code took off this order.
  const keySaved = openRule
    ? (basketOffer.parts.find((part) => part.offerId === openRule.id)?.saved ?? 0) +
      (delivered.offerId === openRule.id ? delivered.base - deliveryFee : 0)
    : 0;
  const offerRows = orderOfferRows({
    lines: lineOfferHits,
    // Taken off first and never above the goods, so whole.
    basket: basketOffer,
    delivery: { offerId: delivered.offerId, saved: delivered.base - deliveryFee },
  });
  // Discount engine: re-resolve the coupon against the PUBLISHED discounts
  // server-side (never trust a client-supplied amount); records discount_amount
  // and reduces the collected total. Free-shipping threshold stays on the
  // pre-discount subtotal. The code's use limits travel with the order to
  // create_storefront_order, which counts and records the use (see orderData).
  const couponNow = new Date();
  const couponDefinition = findActiveDiscount(
    payload.couponCode,
    commerce?.discounts,
    couponNow,
  );
  const discount = couponDefinition
    ? computeDiscount(subtotal, couponDefinition.code, [couponDefinition], couponNow)
    : null;
  const couponAmount = discount?.amount_iqd ?? 0;
  // Bundle engine: re-resolve "frequently bought together" bundles against the
  // PUBLISHED config (never trust the client). Bundle savings fold into the
  // order's total discount_amount alongside any coupon, so the recorded total
  // and the courier-collected amount both reflect them.
  const bundleSummary = computeBundleDiscounts(
    paidItems,
    commerce?.bundles,
  );
  // Referral: a friend's code on a FIRST order. Eligibility is one SQL rule
  // (referral_check) that the preview endpoint also runs: the code exists in
  // THIS tenant, it is not the buyer's own, and the buyer — by normalised
  // phone — has no earlier live order with this store. The amount comes from
  // the PUBLISHED config, never the client. It does not stack on a coupon.
  let referral: { code: string } | null = null;
  let referralWanted = 0;
  const referralCode = normalizeReferralCode(payload.referralCode);
  if (referralCode && !discount) {
    const amount = computeReferralDiscount(subtotal, commerce?.referral, commerce?.loyalty);
    if (amount > 0) {
      const { data: check, error: checkErr } = await supabase.rpc("referral_check", {
        _tenant_id: payload.tenantId,
        _code: referralCode,
        _phone: phone,
      });
      if (checkErr) {
        // Fail closed: the form previewed this discount, so placing the order
        // without it on a transient error would charge more than was shown.
        console.error("[checkout] referral check failed:", checkErr);
        return { success: false, error: "ما كدرنا نتأكد من رمز صديقك. جرّب مرة ثانية.", retryable: isTransientDbError(checkErr) };
      }
      const row = Array.isArray(check) ? check[0] : null;
      // The SQL already refuses a buyer's own code; the phone comparison here
      // is the same rule, kept so no SQL change can quietly reopen it.
      if (row?.ok && row.referrer_phone && row.referrer_phone !== phone) {
        referral = { code: referralCode };
        referralWanted = amount;
      }
    }
  }

  // Each engine caps itself at the subtotal; their SUM must be capped too, or a
  // coupon plus a bundle records a negative total. Applied in sequence, each
  // against what the previous left — and points are then priced against the
  // remainder, so no points are spent on a discount the order cannot take.
  const [offerApplied, couponApplied, bundleApplied, referralApplied] = stackDiscounts(subtotal, [
    basketOffer.amount,
    couponAmount,
    bundleSummary.total_amount_iqd,
    referralWanted,
  ]).applied;
  const remainingForPoints = subtotal - offerApplied - couponApplied - bundleApplied - referralApplied;
  // Loyalty: redeem the points the customer chose to spend — reached only
  // Loyalty: the points the customer chose to spend, reached only with the
  // proof checked above. Re-resolved against the PUBLISHED config and the
  // authoritative balance; create_storefront_order takes them in the same
  // transaction that places the order, so an order and its points can never
  // part, whatever happens to the answer.
  const loyaltyCfg = commerce?.loyalty;
  let pointsUsed = 0;
  let pointsDiscount = 0;
  if (payload.redeemPoints && payload.redeemPoints > 0 && loyaltyCfg?.enabled) {
    const { data: bal, error: balErr } = await supabase
      .from("customer_points")
      .select("balance")
      .eq("tenant_id", payload.tenantId)
      .eq("phone", phone)
      .maybeSingle();
    // The form previewed this discount. Like the friend's code above, the
    // order stops rather than charge more than was shown: a read that failed
    // can be sent again, points that are gone cannot.
    if (balErr) {
      console.error("[checkout] points balance read failed:", balErr);
      return { success: false, error: "ما كدرنا نتأكد من نقاطك. جرّب مرة ثانية.", retryable: isTransientDbError(balErr) };
    }
    const priced = { requestedPoints: payload.redeemPoints, subtotalIqd: remainingForPoints, cfg: loyaltyCfg };
    const redemption = computePointsRedemption({ ...priced, balance: bal?.balance ?? 0 });
    const shown = computePointsRedemption({ ...priced, balance: payload.redeemPoints });
    if (redemption.discount_iqd < shown.discount_iqd) return POINTS_REFUSED;
    if (redemption.discount_iqd > 0) {
      pointsUsed = redemption.points_used;
      pointsDiscount = redemption.discount_iqd;
    }
  }

  // The shop's sorry credit on this number, last: it takes off what is left to
  // pay for the goods, and what does not fit stays on the number.
  const credit = await creditRead;
  if (credit === null) return { success: false, error: CREDIT_UNREAD_MESSAGE, retryable: true };
  const { applied, total: discountAmount } = stackDiscounts(subtotal, [
    offerApplied,
    couponApplied,
    bundleApplied,
    referralApplied,
    pointsDiscount,
    credit.left,
  ]);
  const creditApplied = applied[5] ?? 0;
  const goodsTotal = subtotal - discountAmount;
  const grandTotal = goodsTotal + deliveryFee;

  // The shopper agreed to the total on the button. When the order now comes
  // to more (a coupon or an offer ended, the delivery fee went up, the points
  // or the friend's code no longer count), nothing is placed until they agree
  // to the new one. Less, or the same, goes through. A page loaded before
  // this rule sends no total and is served as it was.
  if (payload.shownTotal !== undefined && Math.round(grandTotal) > Math.round(payload.shownTotal)) {
    // Said without the credit unless this number's own link brought them: a
    // made-up total must not be a way to ask what credit a number holds.
    const unsaid = credit.shown ? 0 : creditApplied;
    return {
      success: false,
      error: `صار مجموع طلبك ${formatIqdNumber(grandTotal + unsaid)} د.ع مع التوصيل. أكّد الطلب مرة ثانية إذا يناسبك.`,
      totalChanged: {
        total: grandTotal + unsaid,
        goods: goodsTotal + unsaid,
        deliveryFee,
        ...(payload.couponCode && !discount ? { couponEnded: true } : {}),
      },
    };
  }

  // COD risk signals: the same two-axis verdict the customers console
  // computes, plus what only checkout can see (a duplicate open order, three
  // orders in an hour, a two-word address). Stamped onto the order so ops see
  // it the moment the order lands. Best-effort — a failed lookup is "no
  // signal", never a blocked checkout. Started right after the price check.
  const { data: riskVerdict, error: riskErr } = await riskRead;
  if (riskErr) console.error("[checkout] cod_risk_signals failed:", riskErr);
  const risk = riskErr ? null : stampCodRisk(riskVerdict);

  // Build the order payload in the shape create_order_atomic expects.
  // Convention (apps/platform/lib/order-money.ts): `price` is the line-item
  // subtotal with the discount already taken off, `discount_amount` records
  // that discount, and the courier collects `price + delivery_fee`. Every
  // other source already stores it this way; a gross `price` here made the
  // courier collect the discount back from the shopper.
  // Last ad click recorded by the proxy (cookie, not client payload: the buyer
  // cannot pick which ad gets credit through the checkout request itself).
  const adAttribution = deserializeAdAttribution(
    (await cookies()).get(AD_ATTRIBUTION_COOKIE)?.value,
  );

  // Draft view: a request carrying a valid draft-view preview token for this
  // tenant is the merchant testing unpublished changes, not a shopper. Decided
  // from the httpOnly cookie (never the payload), so it covers every caller.
  const draftView = await isDraftViewRequest(tenant.id);
  // The owner ordering from their own open store is trying it too (Ali, 25
  // Dec): a test, kept out of the sales. Everything else about the order runs
  // as for a shopper, so one press on its card makes it a real one.
  const ownNumber = !draftView && isTenantOwnNumber(tenant, phone);

  const orderData = {
    customer_name: payload.customer.customer_name.trim(),
    phone,
    // create_order_atomic reads `_order_data->>'secondary_phone'`.
    secondary_phone: altPhone,
    // Stored as the OMS/Prime code (BGD), never the storefront two-letter code.
    governorate_code: toOmsGovernorateCode(payload.customer.governorate_code),
    city: payload.customer.city.trim(),
    address_details: payload.customer.address_details.trim(),
    items: verifiedItems.map((i) => {
      // Snapshot the merchant's internal ops name (short_name) rather than the
      // client-supplied marketing title: orders.items[].name is what employees
      // read on the orders page, printing, labels and WhatsApp templates, and
      // it must never be client-controlled anyway. Falls back to the canonical
      // products.name, then to the cart's name for safety.
      const product = productMap.get(i.product_id) as
        | { name?: string | null; short_name?: string | null }
        | undefined;
      const look = lineLooks.get(i.product_id);
      const formAddOn = formAddOns.get(i);
      return {
        product_id: i.product_id,
        variant_id: i.variant_id,
        name: product?.short_name?.trim() || product?.name || i.name,
        // The size or colour as the merchant named the variant: the label
        // and the courier read it, so the buyer's own text never reaches them.
        variant_name: (i.variant_id && variantMap.get(i.variant_id)?.name?.trim()) || null,
        price: i.price,
        quantity: i.quantity,
        ...(look?.image_url ? { image_url: look.image_url } : {}),
        ...(look?.tag_color ? { tag_color: look.tag_color } : {}),
        ...(look?.unit ?? {}),
        // What goes in the box, named by the merchant's own short names, in
        // slot order: the kitchen packs from this.
        ...(i.box_pieces
          ? {
              box_pieces: i.box_pieces.map((id) => ({ product_id: id, name: pieceRows.get(id)?.name ?? "" })),
            }
          : {}),
        // Wrapped as a gift: the line's price already includes the wrap.
        ...(i.gift_wrap === true ? { gift_wrap: true, gift_wrap_price: wrapPrice ?? 0 } : {}),
        // Taken from the order form's add-on box (@scheniders/shared offers):
        // the orders page tags it, and no after-order offer follows it.
        ...(formAddOn?.id ? { offer: { source: "bump" as const, id: formAddOn.id, placement: "form" as const } } : {}),
      };
    }),
    price: goodsTotal,
    delivery_fee: deliveryFee,
    discount_amount: discountAmount,
    status: "new",
    payment_status: "pending",
    source: "storefront",
    ...(adAttribution
      ? { attribution: adAttribution, ad_channel: adAttribution.channel }
      : {}),
    // On the shop's own number the card says why it is a test; what the check
    // makes of a customer (three orders in an hour) says nothing about the owner.
    ...(ownNumber ? { risk_metadata: { own_number: true } } : null),
    ...(risk && !ownNumber
      ? {
          risk_metadata: risk.risk_metadata,
          needs_attention: risk.needs_attention,
          attention_reasons: risk.attention_reasons,
        }
      : {}),
    is_shop_order: true,
    ...(delivery ? { delivery_slot: delivery.slot } : {}),
    notes: payload.customer.notes?.trim() || null,
    // The applied coupon and its limits from the published config:
    // create_storefront_order refuses the order when this phone already used
    // a once-per-phone code or the code has no uses left, and records the use
    // in the same transaction as the order (never stored on the order row).
    ...(discount && couponDefinition ? { coupon: discountRedemption(couponDefinition) } : {}),
    // The friend's code this order is priced and attributed with:
    // create_storefront_order asks referral_check again under the store's
    // order lock, so two first orders from one phone at once cannot both get
    // it (lib/referral-refusal), and records the referral row
    // trg_referral_order_changed pays the referrer from on delivery. Never
    // stored on the order row.
    ...(referral ? { referral: { code: referral.code, discount_iqd: referralApplied } } : {}),
    // The code or link that brought this shopper and what its offer took off,
    // and every offer that priced the order: the same function holds their
    // limits, copies the partner's terms onto the order and writes the rows
    // (never stored on the order row).
    ...(liveOffers.key ? { offer_key: { code_id: liveOffers.key.codeId, saved_iqd: keySaved } } : {}),
    ...(offerRows.length > 0 ? { offer_rows: offerRows.map((row) => ({ ...row })) } : {}),
    // The points this discount cost, taken with the order or not at all.
    ...(pointsUsed > 0 ? { redeem_points: pointsUsed } : {}),
    // The part of discount_amount that is sorry credit, taken off the number
    // with the order (create_storefront_order_with_credit).
    ...(creditApplied > 0 ? { credit_iqd: creditApplied } : {}),
    // What create_order_atomic does not save itself, saved by
    // create_storefront_order in the same transaction, so a lost answer
    // cannot lose it: the chosen delivery day (the order waits in the order
    // book until then); the gift card, receiver and payer (the order's own
    // phone stays the sender's, who gets every confirmation); and the test
    // mark of a draft-view order or the owner's own, which keeps it out of the
    // sales, the fees and the public stats.
    ...(delivery || gift || draftView || ownNumber
      ? {
          on_create: {
            ...(delivery ? { scheduled_date: delivery.date } : {}),
            ...(gift ? { gift } : {}),
            ...(draftView || ownNumber ? { is_test: true } : {}),
          },
        }
      : {}),
    // EC17: create_order_atomic returns the existing order for a repeated key
    // instead of inserting a duplicate.
    idempotency_key: payload.idempotencyKey ?? null,
  };

  // create_order_atomic behind the soft duplicate guard, both under one
  // transaction lock (migration 20261021142000 and its later versions). The
  // guard compares the lines the buyer is PAYING for, named here: a
  // server-added gift must not make two different orders look alike.
  const { data, error } = await supabase.rpc(creditApplied > 0 ? "create_storefront_order_with_credit" : "create_storefront_order", {
    _order_data: orderData,
    _tenant_id: payload.tenantId,
    _paid_product_ids: Array.from(new Set(paidItems.map((i) => i.product_id))),
    _duplicate_window_minutes: DUPLICATE_ORDER_WINDOW_MINUTES,
  });

  if (error?.hint === BILLING_PAUSED_HINT) {
    // An unpaid store past its lock allowance (handoff A1). The store's
    // WhatsApp lets the sale go through by hand, and the cart is kept so the
    // merchant can call once the store is back.
    await keepRefusedCart();
    return { success: false, paused: true, error: billingPausedMessage(storeNumber), ...storeWhatsapp };
  }

  // An offer's or the code's own limit refused the order under the lock.
  // Checked before the older coupon: they share the "used by this phone" and
  // "used up" answers, and a coupon is never priced beside a code's offer.
  const refusedOffer = offerRefusal(error, keySaved > 0);
  if (refusedOffer) {
    return { success: false, error: refusedOffer.message, offersChanged: true, dropOffers: { offerIds: refusedOffer.offerIds, key: refusedOffer.key } };
  }

  // The coupon's use limit refused the order. Nothing was placed: the shopper
  // is told why, and never gets an order quietly priced without the discount
  // the cart showed.
  const couponRefusal = couponLimitRefusal(error);
  if (couponRefusal) {
    return { success: false, error: couponRefusal.message, couponRefused: couponRefusal.reason };
  }

  // The friend's code no longer holds under the order lock: another order
  // from this phone was placed first. Nothing was placed; the shopper is
  // told, as for a coupon.
  if (referralRefused(error)) {
    return { success: false, error: REFERRAL_NOT_ELIGIBLE_MESSAGE };
  }

  // The balance moved after the read above (another order spent it first).
  // Nothing was placed and no points were taken.
  if (pointsRefused(error)) return POINTS_REFUSED;

  // Another order from this number took the credit first. Nothing was placed;
  // the next try prices without it.
  if (creditChanged(error)) return { success: false, error: CREDIT_CHANGED_MESSAGE };

  if (error) {
    console.error("[checkout] create_storefront_order failed:", error);
    // The RPC's transaction rolled back — or, for a transport failure, its
    // outcome is unknown; the client's same-key resend is then answered by
    // the replay lookup above.
    return { success: false, error: "ما كدرنا نسجّل طلبك. جرّب مرة ثانية.", retryable: isTransientDbError(error) };
  }

  // create_order_atomic returns the created order row (or its id)
  const raw = Array.isArray(data) ? data[0] : data;
  const orderRow = raw as Record<string, unknown> | null;
  const orderId = (orderRow?.id ?? orderRow?.order_id ?? null) as string | null;

  // Soft duplicate guard (create_storefront_order): this phone placed an
  // order with the same lines to the same governorate minutes ago, and that
  // order came back instead of a new one. None of a new order's side effects
  // apply. The answer names no order (see SubmitCheckoutResult.duplicate).
  if (orderRow && isDuplicateGuardRow(orderRow)) {
    if (orderId) after(() => recordStoppedRepeat(supabase, tenant.id, orderId));
    queueMissedConfirmation(orderRow, tenant.id);
    return { success: true, replayed: true, duplicate: true };
  }

  // A concurrent submit with the same key placed the order first: this call
  // got that order back, and none of a new order's side effects below apply.
  if (orderRow && orderId && isReplayRow(orderRow)) {
    queueMissedConfirmation(orderRow, tenant.id);
    return replayResult({
      id: orderId,
      order_id: typeof orderRow.order_id === "string" ? orderRow.order_id : null,
      price: Number(orderRow.price),
      delivery_fee: Number(orderRow.delivery_fee),
    });
  }

  // This phone's hourly allowance counts orders placed, never attempts that
  // failed (lib/checkout-rate-limit).
  after(() => countPlacedOrder(tenant.id, phone));

  // Instant WhatsApp confirmation, the same cod_order_confirm a Lightfunnels
  // order gets. Queued only for an order THIS call created (both replay paths
  // returned above) and never for a test order. Only the id
  // travels: the platform endpoint re-reads the row, takes the tenant from it
  // and applies every other gate. The publish runs after the response
  // (next/server `after`), so it never delays or fails the order.
  // A deal this order can really be shown holds the confirmation until the
  // deal closes (the shopper's yes changes the total it quotes); the upsell
  // route sends it early once they answer. Only deals the thank-you page can
  // show count: a store whose page has no offer section, or a sold-out offer
  // product, holds nothing and covers nothing.
  const createdRowId = orderRow?.id;
  const proofSecret = upsellProofSecret();
  // One add-on per order: an order that took the form's add-on is offered
  // nothing after it; nor is one the COD risk check flagged.
  const offersAfterOrder =
    offersOn && !hasOfferLine(orderData.items) && risk?.needs_attention !== true;
  const openDeals =
    orderId && proofSecret && offersAfterOrder && thankYouPageShowsOffers(tenant.store_config_v2)
      ? await dealsOpenAtCheckout(supabase, payload.tenantId, orderData.items, dealsRead)
      : [];
  if (typeof createdRowId === "string" && !draftView && visitorKey && priceTests.length > 0) {
    const orderProductIds = orderData.items.map((i) => i.product_id);
    after(() => recordPriceTestOrder(tenant.id, priceTests, visitorKey, createdRowId, orderProductIds));
  }
  if (typeof createdRowId === "string" && !draftView) {
    const listCode = await visitorPriceList(tenant.id);
    if (listCode) after(() => countPriceListOrder(tenant.id, listCode, createdRowId));
    const formEvents = formOfferEvents(tenant.id, createdRowId, payload.offerShown, bumpOffers, orderData.items);
    if (formEvents.length > 0) after(() => recordOfferEvents(supabase, formEvents));
    // The code's own part of the discount, for the same results.
    if (discount && couponDefinition) {
      const codeUse = {
        tenantId: tenant.id,
        orderId: createdRowId,
        codeLower: discountCodeKey(couponDefinition.code),
        saved: couponApplied,
      };
      after(() => recordCodeSaving(supabase, codeUse));
    }
  }
  const heldMinutes = dealHoldMinutes(openDeals);
  if (typeof createdRowId === "string" && heldMinutes !== null) {
    // The clock this order's deals run on, fixed now: the merchant can
    // change a deal's window on the Offers page while the order is open,
    // and the upsell route closes the deal at the earlier of the two. A
    // failed write leaves the deal's current window in charge (the old
    // behaviour), so it is logged and the order goes on.
    const { error: windowErr } = await supabase
      .from("orders")
      .update({ offer_window_minutes: heldMinutes })
      .eq("id", createdRowId)
      .eq("tenant_id", tenant.id);
    if (windowErr) console.error("[checkout] could not save the offer clock:", windowErr);
  }
  if (typeof createdRowId === "string" && !draftView && !ownNumber) {
    queueOrderConfirmation({ id: createdRowId, tenantId: tenant.id }, { holdSeconds: dealHoldSeconds(openDeals) });
  }

  // Loyalty earn is NOT credited here. A COD order placed is not an order
  // paid: points are credited by trg_loyalty_order_changed when the order
  // reaches delivered/completed, and taken back if it leaves that state
  // (live migrations 20260909225706 + 20260909225854). Redemption above
  // stays at placement because the discount is baked into the order total.

  // After the order: the shopper is waiting on this answer for the
  // thank-you page, and nothing below changes it, so it all runs after the
  // response (next/server `after`) instead of costing the order one more
  // database wait. A draft-view order is the merchant testing, so none of it
  // runs for one.
  //
  // Abandoned-cart recovery: this phone just ordered, so mark its open
  // capture recovered. The worklist then drops it and no reminder can go
  // out. Whether a reminder came first is derived in the database
  // (abandoned_carts.recovery_kind), so the split cannot drift from the
  // timestamps. Best-effort: a failure here must never fail the order, so it
  // is logged with the order id, not thrown.
  //
  // Server-side Purchase (Meta/TikTok CAPI), deduped with the browser pixel
  // via the shared event_id. Best-effort, never blocks or fails the order;
  // sendPurchaseCapi logs its own failures and never throws. The send keys
  // come from the lockbox, never from the store design. The request context
  // (ip, user agent, click ids) is read here, while the request is live.
  if (!draftView) {
    const pixelBase = tenant.store_config_v2?.globals?.analytics_pixels?.base as
      | AnalyticsConfig
      | undefined;
    const purchase =
      payload.purchaseEventId && pixelBase
        ? {
            tenantId: payload.tenantId,
            eventId: payload.purchaseEventId,
            customer: {
              phone,
              name: payload.customer.customer_name,
              governorate: payload.customer.governorate_code,
            },
            value: grandTotal,
            contents: verifiedItems.map((i) => ({
              id: i.product_id,
              quantity: i.quantity,
              item_price: i.price,
            })),
            context: await capiRequestContext(payload.tenantId),
          }
        : null;
    const tenantId = payload.tenantId;
    after(async () => {
      const [recoverRead, visitRead, analytics] = await Promise.all([
        supabase
          .from("abandoned_carts")
          .update({ recovered_at: new Date().toISOString() })
          .eq("tenant_id", tenantId)
          .eq("phone", phone)
          .is("recovered_at", null),
        // The same visit under a number the shopper corrected is no lead either.
        visitorKey
          ? supabase.rpc("drop_visit_carts", { _tenant_id: tenantId, _visitor_key: visitorKey, _keep_phone: phone })
          : null,
        pixelBase ? withCapiKeys(pixelBase, tenantId) : null,
      ]);
      if (recoverRead.error) {
        console.error(
          `[checkout] could not mark abandoned cart recovered for order ${orderId ?? "(no id)"}:`,
          recoverRead.error,
        );
      }
      if (visitRead?.error) {
        console.error(`[checkout] could not drop the visit's other carts for order ${orderId ?? "(no id)"}:`, visitRead.error);
      }
      if (!analytics) return;
      if (purchase) {
        await sendPurchaseCapi({ analytics, ...purchase });
      } else if (analytics.meta_capi_token || analytics.tiktok_capi_token) {
        // A CAPI token is set but this order sends nothing server-side: say why.
        console.warn(
          `[capi] order ${orderId ?? "(no id)"} skipped: no purchase event_id from the client`,
        );
      }
    });
  }

  // Post-purchase offer: hand THIS browser — and only this one — the proof
  // that it placed the order. The upsell route re-derives everything else.
  const upsellToken =
    orderId && proofSecret
      ? signUpsellProof({ tenantId: payload.tenantId, orderId }, proofSecret)
      : undefined;
  // The night-blue cover (helpers/deal-cover) is for the long story page,
  // which takes the whole screen; the short card rises over the receipt.
  const dealPending = upsellToken !== undefined && openDeals.some((d) => d.deal.look === "story");

  return {
    success: true,
    orderId: orderId ?? undefined,
    orderNumber: (orderRow?.order_id as string) ?? undefined,
    total: grandTotal,
    deliveryFee,
    ...(discount
      ? { discount: { code: discount.code, amount: couponApplied } }
      : referral
        ? { discount: { code: referral.code, amount: referralApplied } }
        : {}),
    ...(creditApplied > 0 ? { credit: creditApplied } : {}),
    ...(upsellToken ? { upsellToken } : {}),
    ...(dealPending ? { dealPending: true } : {}),
  };
}
