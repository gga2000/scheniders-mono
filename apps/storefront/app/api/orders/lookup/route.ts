import { NextResponse } from "next/server";
import { normalizeIraqiMobile, toLatinDigits } from "@scheniders/shared";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { grantOrderPage } from "@/lib/order-page";
import { clientIp, consumeRateLimit, phoneBucket, type RateLimitResult } from "@/lib/rate-limit";
import { proofGuessRefusal, recordProofMiss } from "@/lib/loyalty-proof";
import { SendLogReadError, confirmationsSentByNumber } from "@/lib/order-confirmation-sent";

export const dynamic = "force-dynamic";

// Bounded so a limiter key, and the RPC input, stay small.
// `order_number` is optional: with it the lookup answers one order (and,
// because phone AND number match, may name the customer); without it the
// phone alone lists its latest orders, masked (see lookup_orders_by_phone
// and MASKED_ORDER_NUMBER below).
//
// Both are read however the shopper writes them, as the checkout reads its
// phone: Arabic digits, +964 or 00964, spaces, and a number copied out of a
// message with its "#" or the invisible marks around it.
const querySchema = z.object({
  tenant_id: z.string().uuid(),
  order_number: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => toLatinDigits(v ?? "").replace(/[\s#\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "") || null),
  phone: z
    .string()
    .min(1)
    .max(40)
    .transform((v) => normalizeIraqiMobile(v) ?? v),
  /** The shopper asked for the order's own page. Phone AND number open it to
   *  read, without the address; changing it takes the phone it was placed on
   *  or the shop's link (@scheniders/shared/order-page-token). */
  open_page: z.literal(true).optional(),
});

const phoneRowSchema = z.object({
  order_number: z.string(),
  stage: z.string(),
  placed_at: z.string(),
  item_count: z.number().int(),
});

const lookupRowSchema = z.object({
  order_number: z.string(),
  /** Coarse bucket (placed/confirmed/shipped/delivered) — kept for older clients. */
  status: z.string(),
  customer_name: z.string().nullable(),
  governorate: z.string().nullable(),
  /** Customer-facing stage (ten values). Optional so the row still validates
   *  against the RPC as deployed before migration 20260909220811. */
  stage: z.string().nullish(),
  /** First ordered product's slug, for a "rate your order" link. */
  review_product_slug: z.string().nullish(),
});

/**
 * A phone-only answer carries no digit of the order number. Phone + order
 * number is the second factor that unlocks loyalty points
 * (lib/loyalty-proof.ts) and the one-order view with the customer's name.
 * Order numbers are <source><YYMMDD><seq>, and this answer already gives the
 * day (placed_at), so even a 4-character tail rebuilt the whole number and
 * turned the phone alone into that proof. Shoppers tell their orders apart
 * by day, item count and stage.
 */
const MASKED_ORDER_NUMBER = "•••";

// lookup_order is EXECUTE-granted to service_role only (migration
// 20261021090300). With the anon key anyone could call it straight against
// PostgREST, around the limiter below, and walk a known phone's sequential
// order numbers (or a known order's phones) without bound. This route and
// /api/loyalty/balance are therefore its only callers, each rate-limited.
// Beside the functions, the service role reads one thing here: whether the
// orders they just returned had their WhatsApp confirmation sent
// (lib/order-confirmation-sent), for those orders of that tenant only.

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/**
 * The returned orders, by number, whose WhatsApp confirmation the platform
 * logged as sent: the tracker names WhatsApp for those alone. Unknown is
 * "not sent": the tracker then names no channel, which is true either way,
 * so a send log that cannot be read never takes tracking down.
 */
async function confirmationsShown(
  svc: Svc,
  tenantId: string,
  orderNumbers: readonly string[],
): Promise<ReadonlySet<string>> {
  try {
    return await confirmationsSentByNumber(svc, tenantId, orderNumbers);
  } catch (e) {
    if (!(e instanceof SendLogReadError)) throw e;
    console.error("[api/orders/lookup] confirmation sent", e.message);
    return new Set();
  }
}

/** Lookup windows. A shopper checks an order a handful of times; these
 *  only bite on guessing. The per-IP cap is loose because Iraqi mobile
 *  carriers put many shoppers behind one CGNAT address. */
const LOOKUP_WINDOW_SECONDS = 600;
const LOOKUP_LIMIT_PER_IP = 60;
const LOOKUP_LIMIT_PER_ORDER = 10;
const LOOKUP_LIMIT_PER_PHONE = 10;

/**
 * The lookup answers "does this phone own this order" and, on a yes,
 * returns the customer's name. Order numbers are sequential, so without a
 * cap a caller who knows one number could walk the order space, or brute
 * force the phone for a known order. Three buckets, each in its own key:
 *   - per IP: bulk scanning from one address
 *   - per (tenant, order number): phone guessing against one order from
 *     many addresses
 *   - per (tenant, phone): order-number walking for one known phone. The
 *     phone is hashed so the limiter table never holds a raw number.
 * Returns seconds to wait when any bucket is exhausted, else null.
 */
async function lookupRateLimited(
  request: Request,
  tenantId: string,
  orderNumber: string | null,
  phone: string,
): Promise<number | null> {
  const phoneKey = phoneBucket(tenantId, phone);
  // "unknown" only happens off the edge (local dev); one shared bucket for
  // every such caller would throttle them together, so it is skipped.
  const ip = clientIp(request.headers);
  // Fail-open: ownership is still proven inside lookup_order (order number
  // AND phone must match), so a limiter outage must not take tracking down
  // for every shopper.
  const mode = "fail-open";
  const checks = await Promise.all([
    ip !== "unknown" ? consumeRateLimit(`track:ip:${ip}`, LOOKUP_LIMIT_PER_IP, LOOKUP_WINDOW_SECONDS, mode) : null,
    // A phone-only lookup names no order, so it has no per-order bucket; the
    // per-phone bucket below is what bounds it.
    orderNumber !== null
      ? consumeRateLimit(`track:order:${tenantId}:${orderNumber}`, LOOKUP_LIMIT_PER_ORDER, LOOKUP_WINDOW_SECONDS, mode)
      : null,
    consumeRateLimit(`track:phone:${phoneKey}`, LOOKUP_LIMIT_PER_PHONE, LOOKUP_WINDOW_SECONDS, mode),
  ]);
  const blocked = checks.filter((c): c is RateLimitResult => c !== null && !c.allowed);
  if (blocked.length === 0) return null;
  return Math.max(1, ...blocked.map((c) => c.retryAfterSeconds));
}

// POST, not GET: the request carries a customer's phone number, and a query
// string is written to edge access logs and leaks via Referer. The body is not.
export async function POST(request: Request): Promise<NextResponse> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Bad request" }, { status: 400 });
    }
    const parsed = querySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Bad request" }, { status: 400 });
    }

    const { tenant_id, order_number, phone } = parsed.data;

    const limited = await lookupRateLimited(request, tenant_id, order_number, phone);
    if (limited !== null) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(limited) } },
      );
    }

    const supabase = createSupabaseServiceClient();

    if (order_number === null) {
      const { data, error } = await supabase.rpc("lookup_orders_by_phone", {
        p_tenant_id: tenant_id,
        p_phone: phone,
      });
      if (error) {
        console.error("[api/orders/lookup] by phone", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
      }
      const rows = z.array(phoneRowSchema).safeParse(data);
      if (!rows.success) {
        console.error("[api/orders/lookup] by phone: unexpected rows", rows.error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
      }
      if (rows.data.length === 0) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const sent = await confirmationsShown(
        supabase,
        tenant_id,
        rows.data.map((row) => row.order_number),
      );
      return NextResponse.json({
        orders: rows.data.map((row) => ({
          ...row,
          order_number: MASKED_ORDER_NUMBER,
          confirmation_sent: sent.has(row.order_number),
        })),
      });
    }

    // Phone + number answers the same pair the loyalty proof does, so it
    // shares that proof's daily budget of wrong guesses per phone and per IP
    // (lib/loyalty-proof.ts): without it, the ten-minute buckets above let a
    // known day's ~1,000 order numbers through in hours. Fail-closed, unlike
    // the buckets above: an outage stops number lookups only, and the
    // phone-only list above still answers. A right answer spends nothing, so
    // the tracker's live refresh of the shopper's own order never runs it down.
    const guess = { tenantId: tenant_id, phone, ip: clientIp(request.headers) };
    const guessWait = await proofGuessRefusal(guess);
    if (guessWait !== null) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(guessWait) } },
      );
    }

    const { data, error } = await supabase.rpc("lookup_order", {
      p_tenant_id: tenant_id,
      p_phone: phone,
      p_order_number: order_number,
    });

    if (error) {
      console.error("[api/orders/lookup]", error);
      return NextResponse.json(
        { error: "Internal server error" },
        { status: 500 },
      );
    }

    const rows = z.array(lookupRowSchema).safeParse(data);
    if (!rows.success || rows.data.length === 0) {
      // No order of that number with that phone: a wrong guess.
      if (rows.success) await recordProofMiss(guess);
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const row = rows.data[0];
    const sent = await confirmationsShown(supabase, tenant_id, [row.order_number]);
    const res = NextResponse.json({
      order_number: row.order_number,
      status: row.status,
      customer_name: row.customer_name ?? undefined,
      governorate: row.governorate ?? undefined,
      stage: row.stage ?? undefined,
      review_product_slug: row.review_product_slug ?? undefined,
      confirmation_sent: sent.has(row.order_number),
    });
    if (parsed.data.open_page) {
      const { data: order, error: idError } = await supabase
        .from("orders")
        .select("id")
        .eq("tenant_id", tenant_id)
        .eq("order_id", row.order_number)
        .is("deleted_at", null)
        .maybeSingle();
      if (idError || !order) {
        console.error("[api/orders/lookup] open page", idError?.message ?? "order gone");
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
      }
      await grantOrderPage(res, { tenantId: tenant_id, orderId: order.id, level: "view" });
    }
    return res;
  } catch (e) {
    console.error("[api/orders/lookup]", e);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
