import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isPriceListCode, PRICE_LIST_COOKIE, PRICE_LIST_COOKIE_MAX_AGE, priceListCookieValue } from "@scheniders/shared";
import { isLikelyBot } from "@/lib/bot-user-agent";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// A customer opened a shop's price list (components/price-list-opened.tsx):
// counted for the day, and remembered on their phone so an order in the next
// week counts for the list too. Nothing about the customer is kept.

const bodySchema = z.object({ tenant_id: z.string().uuid(), code: z.string().refine(isPriceListCode) });

/** Per caller address, per hour: a carrier puts many phones behind one. */
const OPENS_PER_CALLER_PER_HOUR = 60;

export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const { tenant_id: tenantId, code } = parsed.data;
  const userAgent = req.headers.get("user-agent");
  if (!userAgent || isLikelyBot(userAgent)) return new NextResponse(null, { status: 204 });

  const room = await consumeRateLimit(`price-list:ip:${tenantId}:${clientIp(req.headers)}`, OPENS_PER_CALLER_PER_HOUR, 3600, "fail-closed");
  if (room.allowed) {
    const { error } = await createSupabaseServiceClient().rpc("count_price_list_open", { _tenant_id: tenantId, _code: code });
    if (error) console.error("[price-list] opening not counted:", error.message);
  }

  const res = new NextResponse(null, { status: 204 });
  res.cookies.set({
    name: PRICE_LIST_COOKIE,
    value: priceListCookieValue(tenantId, code),
    maxAge: PRICE_LIST_COOKIE_MAX_AGE,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
