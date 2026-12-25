import { NextResponse } from "next/server";
import { z } from "zod";
import { isOwnPageWrite } from "@scheniders/shared/same-origin";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { loadOrderPage, orderOnTheRoad, orderPageGrants, OrderPageReadError } from "@/lib/order-page";
import { CatalogueReadError } from "@/lib/order-page-catalogue";
import { orderPageActionSchema, runOrderPageAction } from "@/lib/order-page-actions";
import type { OrderPageError } from "@/lib/order-page-view";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// =====================================================================
// The shopper's private order page
// =====================================================================
//   GET  ?tenant_id=…            this browser's orders at that store
//   GET  ?tenant_id=…&part=bar   only the one on the road, for the store's bar
//   POST {tenant_id, order_id, action, …}   one change, then the fresh page
//
// The signed cookie decides who (lib/order-page). Without a grant for the
// order every answer is the same 404, so nothing here tells whether an order
// exists. A cookie travels with requests other pages make too, so a write is
// taken only from the store's own page.
// =====================================================================

const NO_STORE = { "Cache-Control": "private, no-store" };
const STATUS: Record<OrderPageError, number> = {
  invalid: 400,
  phone: 422,
  gone: 404,
  closed: 409,
  changed: 409,
  sold_out: 409,
  limit: 409,
  rate: 429,
  server: 503,
};
const refuse = (error: OrderPageError) => NextResponse.json({ error }, { status: STATUS[error], headers: NO_STORE });

function readFailed(e: unknown): NextResponse {
  if (!(e instanceof OrderPageReadError || e instanceof CatalogueReadError)) throw e;
  console.error("[my-order]", e.message);
  return refuse("server");
}

export async function GET(req: Request): Promise<NextResponse> {
  const params = new URL(req.url).searchParams;
  const tenantId = z.string().uuid().safeParse(params.get("tenant_id"));
  if (!tenantId.success) return refuse("invalid");
  const grants = await orderPageGrants(tenantId.data);
  if (grants.length === 0) return refuse("gone");
  try {
    const svc = createSupabaseServiceClient();
    if (params.get("part") === "bar") {
      return NextResponse.json({ order: await orderOnTheRoad(svc, tenantId.data, grants) }, { headers: NO_STORE });
    }
    const page = await loadOrderPage(svc, tenantId.data, grants);
    return page ? NextResponse.json(page, { headers: NO_STORE }) : refuse("gone");
  } catch (e) {
    return readFailed(e);
  }
}

const targetSchema = z.object({ tenant_id: z.string().uuid(), order_id: z.string().uuid() });

/** Changes one order takes in ten minutes: a shopper fixing things needs a
 *  few, a script does not get to write all day. */
const WRITES_PER_ORDER = 30;
const WRITE_WINDOW_SECONDS = 600;

export async function POST(req: Request): Promise<NextResponse> {
  if (!isOwnPageWrite(req.method, req.headers, req.headers.get("host") ?? "")) return refuse("gone");
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return refuse("invalid");
  }
  const target = targetSchema.safeParse(body);
  const action = orderPageActionSchema.safeParse(body);
  if (!target.success || !action.success) return refuse("invalid");

  const grants = await orderPageGrants(target.data.tenant_id);
  const grant = grants.find((g) => g.orderId === target.data.order_id);
  if (!grant) return refuse("gone");
  const limit = await consumeRateLimit(`my-order:${grant.orderId}`, WRITES_PER_ORDER, WRITE_WINDOW_SECONDS, "fail-open");
  if (!limit.allowed) return refuse("rate");

  try {
    const svc = createSupabaseServiceClient();
    const outcome = await runOrderPageAction(svc, grant, action.data);
    if (!outcome.ok) return refuse(outcome.error);
    const page = await loadOrderPage(svc, grant.tenantId, grants);
    return page ? NextResponse.json(page, { headers: NO_STORE }) : refuse("gone");
  } catch (e) {
    return readFailed(e);
  }
}
