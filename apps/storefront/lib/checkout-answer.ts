// =====================================================================
// How an order route answers what the checkout said
// =====================================================================
// Shared by the order forms (/api/checkout/orders) and by the basket several
// people filled (/api/group-basket/order): the same statuses, the same
// cookies on this browser, the same purchase counted once.
// =====================================================================

import { cookies } from "next/headers";
import { NextResponse, after } from "next/server";
import { assignAbArm, type Experiment, type GovernorateCode } from "@scheniders/shared";
import type { SubmitCheckoutResult } from "@/app/actions/checkout";
import { isDraftViewRequest } from "./draft-view";
import { noKeyCookie, offCookie, readVisitorOffers } from "./offer-key";
import { grantOrderPage } from "./order-page";
import { rememberOrdered } from "./ordered-before";
import { createSupabaseServiceClient } from "./supabase/server";

export async function checkoutAnswer(
  { tenantId, governorate, items }: { tenantId: string; governorate: GovernorateCode; items: ReadonlyArray<{ product_id: string }> },
  { dropOffers, ...result }: SubmitCheckoutResult,
): Promise<NextResponse> {
  // A replayed submit — the same idempotency key (EC17) or the soft
  // duplicate guard — answers an order whose purchase and experiment rows
  // were written when it was placed; writing them again would count one
  // order twice.
  if (result.success && !result.replayed) {
    const visitorKey = (await cookies()).get("sb_vid")?.value;
    // A test order placed from draft view is the merchant, not a
    // converted shopper — keep it out of the experiment's revenue.
    if (visitorKey && !(await isDraftViewRequest(tenantId))) {
      // The shopper is waiting on this answer for the thank-you page, and
      // these rows are analytics: written after the response
      // (next/server `after`), so their three database round trips never
      // delay the order on a slow phone connection.
      const orderId = result.orderId ?? null;
      const total = result.total;
      after(() => recordOrderEvents({ tenantId, visitorKey, items, orderId, total }));
    }
  }

  if (result.success) {
    const res = NextResponse.json(result, { status: 200 });
    rememberOrdered(res, governorate);
    // This browser placed the order, so it may open the order's private
    // page and is offered the same order again. The soft duplicate guard's
    // answer names no order (it only knows the phone matched) and so opens
    // nothing.
    if (result.orderId) await grantOrderPage(res, { tenantId, orderId: result.orderId, level: "full", placed: true });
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
    const { off } = readVisitorOffers(tenantId, (name) => jar.get(name)?.value);
    if (dropOffers.offerIds.length > 0) res.cookies.set(offCookie([...off, ...dropOffers.offerIds]));
    if (dropOffers.key) res.cookies.set(noKeyCookie());
    return res;
  }
  // A platform failure (the database did not answer) is not the order's
  // fault: 503 tells the client the same request — same idempotency key —
  // may be sent again. Everything else, including line `issues` and the
  // `new_price` self-heal, is the 422 the shopper acts on.
  return NextResponse.json(result, { status: result.retryable ? 503 : 422 });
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
