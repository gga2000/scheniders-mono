import { NextResponse, after } from "next/server";
import { z } from "zod";
import { cookies } from "next/headers";
import {
  IRAQ_GOVERNORATES,
  assignAbArm,
  normalizeIraqiMobile,
  type GovernorateCode,
  type Experiment,
} from "@scheniders/shared";
import { submitCheckout } from "@/app/actions/checkout";
import { grantOrderPage } from "@/lib/order-page";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { isDraftViewRequest } from "@/lib/draft-view";
import { noKeyCookie, offCookie, readVisitorOffers } from "@/lib/offer-key";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Only canonical OMS governorate codes (BG/BA/…) are accepted — never the
// human-readable name. Guards the order pipeline against malformed input.
const GOVERNORATE_CODES = IRAQ_GOVERNORATES.map((g) => g.code) as [
  GovernorateCode,
  ...GovernorateCode[],
];

/** The most characters an order note may hold. The forms check it before they
 *  send (NOTES_MAX_LENGTH in @scheniders/sections). */
const NOTES_MAX = 500;

export const checkoutOrderBodySchema = z.object({
  tenant_id: z.string().uuid(),
  customer_name: z.string().trim().min(1),
  phone: z.string().min(1),
  governorate_code: z.enum(GOVERNORATE_CODES),
  city: z.string().min(1),
  address_details: z.string().min(1),
  /** Optional second number the courier tries when `phone` doesn't answer
   *  (the PDP buy box's "رقم بديل"). Normalised to 07XXXXXXXXX below and
   *  stored on `orders.secondary_phone` — never smuggled into `notes`. */
  alt_phone: z.string().trim().max(32).optional(),
  email: z.string().email().optional(),
  notes: z.string().max(NOTES_MAX).optional(),
  payment_method: z.enum(["cod", "card", "fastpay"]).optional().default("cod"),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        variant_id: z.string().nullable().default(null),
        name: z.string(),
        variant_name: z.string().nullable().default(null),
        price: z.number(),
        quantity: z.int().min(1),
        /** A box line's pieces; only the ids travel on, the server names them. */
        box_pieces: z
          .array(z.object({ product_id: z.string().uuid(), name: z.string().max(500) }))
          .max(60)
          .optional(),
        /** Gift wrap on the line (Kids template); the server prices it. */
        gift_wrap: z.boolean().optional(),
      }),
    )
    .min(1),
  /** The delivery day and window chosen in `delivery_when` (Menu template). */
  delivery: z
    .object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), window_id: z.string().min(1).max(40) })
    .optional(),
  /** A gift (Gifts template): the card, the receiver and who pays. The
   *  buyer fields above are the SENDER; the address is the receiver's. */
  gift: z
    .object({
      message: z.string().max(1000),
      anonymous: z.boolean(),
      surprise: z.boolean(),
      recipient_name: z.string().trim().min(2).max(200),
      recipient_phone: z.string().trim().min(1).max(32),
      payer: z.enum(["sender", "recipient"]),
    })
    .optional(),
  // EC17: client-generated key to dedupe a re-submitted order (flaky-3G retry).
  // Length-bounded string (UUID or fallback token) — forwarded to the pipeline.
  idempotency_key: z.string().min(8).max(100).optional(),
  /** Discount engine: coupon code (validated + priced server-side). */
  coupon_code: z.string().min(1).max(64).optional(),
  /** Pixel Purchase event_id — reused by the CAPI server twin for dedup. */
  event_id: z.string().min(8).max(100).optional(),
  /** Loyalty: points the customer chose to redeem (server re-validates). */
  redeem_points: z.number().int().min(0).optional(),
  /** Loyalty: a previous order number of this phone — the proof a redemption needs. */
  loyalty_order_number: z.string().trim().min(1).max(40).optional(),
  /** Referral: a friend's code (server re-checks eligibility + prices it). */
  referral_code: z.string().min(1).max(32).optional(),
  /** The order form's add-on box was on screen: its bump id, counted as
   *  shown for the merchant's Offers page (checked against the order). */
  offer_shown: z.string().uuid().optional(),
  /** Offers the page counted into the total it showed (see checkout-payload). */
  offers_shown: z.array(z.string().uuid()).max(20).optional(),
  /** The total the order button showed, delivery included: an order that
   *  comes to more is not placed (`totalChanged`). */
  shown_total: z.number().min(0).optional(),
  // accepted and dropped — not forwarded to the order pipeline
  subtotal: z.number().optional(),
  locale: z.string().optional(),
  ab_test_arms: z.record(z.string(), z.string()).optional(),
});

/** Names what the shopper can fix themselves. `field` lets the form say it in
 *  the page's own language. */
function invalidBodyAnswer(error: z.ZodError): { success: false; error: string; field?: "notes" | "customer_name" } {
  const fields = new Set(error.issues.map((issue) => issue.path[0]));
  if (fields.has("customer_name")) return { success: false, error: "اكتب اسمك.", field: "customer_name" };
  if (fields.has("notes")) {
    return { success: false, error: `الملاحظات طويلة. قصّرها إلى ${NOTES_MAX} حرف أو أقل.`, field: "notes" };
  }
  return { success: false, error: "معلومات الطلب مو صحيحة. راجعها وجرّب مرة ثانية." };
}

/** Warm-up: the order forms call this once the shopper starts on them
 *  (warmOrderRoute in @scheniders/sections). On a fresh server instance the
 *  first request to this route loads its code, measured at ~400 ms on top of
 *  the order itself; this request pays that while the shopper is still
 *  typing, so the order lands on a route that is already loaded. It reads
 *  and writes nothing, and BotID guards POST only. */
export function GET(): NextResponse {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request): Promise<NextResponse> {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "معلومات الطلب مو صحيحة. راجعها وجرّب مرة ثانية." },
        { status: 400 },
      );
    }

    const parsed = checkoutOrderBodySchema.safeParse(body);
    if (!parsed.success) {
      // Our own pages send this body: a field they no longer agree on would
      // refuse every shopper. The names only, never what was typed.
      console.error("[checkout] order body refused:", [...new Set(parsed.error.issues.map((i) => i.path.join(".")))].join(", "));
      return NextResponse.json(invalidBodyAnswer(parsed.error), { status: 400 });
    }

    const data = parsed.data;

    // Same rule as the primary phone (EC23): a COD alt number is only useful
    // if the courier can actually dial it. The client validates on blur, so
    // this only trips for a bypassed/old client — reject rather than store
    // an undialable string.
    const altPhone = data.alt_phone ? normalizeIraqiMobile(data.alt_phone) : null;
    if (data.alt_phone && !altPhone) {
      return NextResponse.json(
        { success: false, error: "الرقم البديل مو صحيح." },
        { status: 422 },
      );
    }

    const payload = {
      tenantId: data.tenant_id,
      idempotencyKey: data.idempotency_key,
      couponCode: data.coupon_code,
      purchaseEventId: data.event_id,
      redeemPoints: data.redeem_points,
      loyaltyOrderNumber: data.loyalty_order_number,
      referralCode: data.referral_code,
      ...(data.offer_shown ? { offerShown: data.offer_shown } : {}),
      ...(data.offers_shown && data.offers_shown.length > 0 ? { offersShown: data.offers_shown } : {}),
      ...(data.shown_total !== undefined ? { shownTotal: data.shown_total } : {}),
      delivery: data.delivery,
      ...(data.gift ? { gift: data.gift } : {}),
      customer: {
        customer_name: data.customer_name,
        phone: data.phone,
        alt_phone: altPhone,
        governorate_code: data.governorate_code,
        city: data.city,
        address_details: data.address_details,
        notes: data.notes,
      },
      items: data.items.map((i) => ({
        product_id: i.product_id,
        variant_id: i.variant_id,
        name: i.name,
        variant_name: i.variant_name,
        price: i.price,
        quantity: i.quantity,
        ...(i.box_pieces ? { box_pieces: i.box_pieces.map((p) => p.product_id) } : {}),
        ...(i.gift_wrap === true ? { gift_wrap: true } : {}),
      })),
    };

    const { dropOffers, ...result } = await submitCheckout(payload);

    // A replayed submit — the same idempotency key (EC17) or the soft
    // duplicate guard — answers an order whose purchase and experiment rows
    // were written when it was placed; writing them again would count one
    // order twice.
    if (result.success && !result.replayed) {
      const visitorKey = (await cookies()).get("sb_vid")?.value;
      // A test order placed from draft view is the merchant, not a
      // converted shopper — keep it out of the experiment's revenue.
      if (visitorKey && !(await isDraftViewRequest(data.tenant_id))) {
        // The shopper is waiting on this answer for the thank-you page, and
        // these rows are analytics: written after the response
        // (next/server `after`), so their three database round trips never
        // delay the order on a slow phone connection.
        const tenantId = parsed.data.tenant_id;
        const items = payload.items;
        const orderId = result.orderId ?? null;
        const total = result.total;
        after(() => recordOrderEvents({ tenantId, visitorKey, items, orderId, total }));
      }
    }

    if (result.success) {
      // Mark this browser as having placed an order — used by audience-segment
      // evaluation (has_ordered_before rule) on subsequent storefront renders.
      const res = NextResponse.json(result, { status: 200 });
      res.cookies.set("sb_ordered", "1", {
        maxAge: 60 * 60 * 24 * 365,
        path: "/",
        sameSite: "lax",
        httpOnly: true,
      });
      res.cookies.set("sb_gov", parsed.data.governorate_code, {
        maxAge: 60 * 60 * 24 * 365,
        path: "/",
        sameSite: "lax",
        httpOnly: true,
      });
      // This browser placed the order, so it may open the order's private
      // page. The soft duplicate guard's answer names no order (it only knows
      // the phone matched) and so opens nothing.
      if (result.orderId) await grantOrderPage(res, { tenantId: parsed.data.tenant_id, orderId: result.orderId, level: "full" });
      return res;
    }
    if (result.retryAfterSeconds !== undefined) {
      return NextResponse.json(result, {
        status: 429,
        headers: { "Retry-After": String(result.retryAfterSeconds) },
      });
    }
    // An offer the page showed no longer holds: this browser stops getting
    // it, and the page reads its prices again (`offersChanged`).
    if (dropOffers) {
      const res = NextResponse.json(result, { status: 422 });
      const jar = await cookies();
      const { off } = readVisitorOffers(data.tenant_id, (name) => jar.get(name)?.value);
      if (dropOffers.offerIds.length > 0) res.cookies.set(offCookie([...off, ...dropOffers.offerIds]));
      if (dropOffers.key) res.cookies.set(noKeyCookie());
      return res;
    }
    // A platform failure (the database did not answer) is not the order's
    // fault: 503 tells the client the same request — same idempotency key —
    // may be sent again. Everything else, including line `issues` and the
    // `new_price` self-heal, is the 422 the shopper acts on.
    return NextResponse.json(result, { status: result.retryable ? 503 : 422 });
  } catch (e) {
    console.error("[api/checkout/orders]", e);
    return NextResponse.json(
      { success: false, error: "ما كدرنا نسجّل طلبك. جرّب مرة ثانية." },
      { status: 500 },
    );
  }
}

/** The first-party funnel's purchase rows and the running experiments' order
 *  events for one placed order. Best-effort: the order is already placed, so
 *  a failed write is logged, never thrown. */
async function recordOrderEvents({
  tenantId,
  visitorKey,
  items,
  orderId,
  total,
}: {
  tenantId: string;
  visitorKey: string;
  items: ReadonlyArray<{ product_id: string }>;
  orderId: string | null;
  total: number | undefined;
}): Promise<void> {
  try {
    const svc = createSupabaseServiceClient();
    // First-party funnel: one purchase row per line product so the
    // merchant's "viewed → bought" per product is exact; the value is
    // the server-computed total on the first row only (revenue sums).
    const { error: funnelErr } = await svc.from("storefront_events").insert(
      items.map((i, idx) => ({
        tenant_id: tenantId,
        visitor_key: visitorKey,
        event_type: "purchase" as const,
        page_id: "checkout",
        product_id: i.product_id,
        order_id: orderId,
        value_iqd: idx === 0 ? Math.round(total ?? 0) : null,
      })),
    );
    if (funnelErr) console.error("[checkout/orders] funnel purchase write failed:", funnelErr);
    // EC19: re-derive the visitor's arm per running experiment from the
    // store config — never trust the client's `ab_test_arms` (which could
    // forge revenue attribution to a chosen arm). Revenue is the
    // server-computed total, not a client value. Only the experiments are
    // read, not the whole store design.
    const { data: tenantRow } = await svc
      .from("tenants")
      .select("experiments:store_config_v2->experiments")
      .eq("id", tenantId)
      .single();
    const experiments = ((tenantRow as { experiments?: Experiment[] | null } | null)?.experiments) ?? [];
    const rows = experiments
      .map((exp) => ({ exp, arm: assignAbArm(exp, visitorKey) }))
      .filter((x): x is { exp: Experiment; arm: string } => x.arm !== null)
      .map(({ exp, arm }) => ({
        tenant_id: tenantId,
        experiment_id: exp.id,
        arm_id: arm,
        visitor_key: visitorKey,
        event_type: "order" as const,
        revenue_iqd: total ?? null,
      }));
    if (rows.length > 0) {
      const { error: evErr } = await svc.from("store_config_experiment_events").insert(rows);
      if (evErr) console.error("[checkout/orders] experiment event write failed:", evErr);
    }
  } catch (e) {
    console.error("[checkout/orders] funnel/experiment event write threw:", e);
  }
}
