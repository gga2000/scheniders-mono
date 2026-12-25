import { NextResponse, type NextRequest } from "next/server";
import { CREDIT_COOKIE, CREDIT_COOKIE_MAX_AGE, creditCookieValue, isCreditCode } from "@scheniders/shared";
import { requireStoreTenant } from "@/lib/route-guards";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The link a shop sends a customer with their sorry credit: /c/<code>. It
 * remembers the code and opens the store; the order forms then say the amount
 * and take it off. The code is not looked up here, so a wrong one opens the
 * store like any link.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ tenant: string; code: string }> }): Promise<NextResponse> {
  const { tenant: tenantParam, code } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  // Relative, so the shopper stays on the host they opened.
  const base = req.headers.get("x-store-base") ?? `/s/${tenantParam}`;
  const res = new NextResponse(null, { status: 302, headers: { Location: base || "/", "Cache-Control": "no-store" } });
  if (isCreditCode(code)) {
    res.cookies.set({
      name: CREDIT_COOKIE,
      value: creditCookieValue(tenant.id, code),
      maxAge: CREDIT_COOKIE_MAX_AGE,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
  return res;
}
