import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  ORDER_PAGE_COOKIE,
  addToOrderPageCookie,
  orderPageCookieOptions,
  orderPageSecret,
  verifyOrderPageToken,
} from "@scheniders/shared/order-page-token";
import { decodeSlugParam } from "@/lib/queries";
import { resolveStoreTenant } from "@/lib/route-guards";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// The link a shop sends its customer. It keeps the token in this browser's
// HttpOnly cookie and moves on to /my-order in the same answer: no page ever
// renders at an address that carries the token, so no ad pixel, script or
// referrer can report it. A bad or expired link lands on the same page, which
// then says how to get a new one.

export async function GET(req: Request, { params }: { params: Promise<{ tenant: string; token: string }> }): Promise<NextResponse> {
  const { tenant: tenantParam, token: tokenParam } = await params;
  const token = decodeSlugParam(tokenParam);
  const secret = orderPageSecret();
  const tenant = await resolveStoreTenant(tenantParam);
  const grant = secret ? verifyOrderPageToken(token, secret) : null;
  const base = req.headers.get("x-store-base") ?? `/s/${tenantParam}`;
  // A relative Location: behind the proxy req.url names the rewritten path.
  const res = new NextResponse(null, {
    status: 303,
    headers: { Location: `${base}/my-order`, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" },
  });
  if (secret && tenant && grant?.tenantId === tenant.id) {
    const held = (await cookies()).get(ORDER_PAGE_COOKIE)?.value;
    res.cookies.set(ORDER_PAGE_COOKIE, addToOrderPageCookie(held, token, secret), orderPageCookieOptions);
  }
  return res;
}
