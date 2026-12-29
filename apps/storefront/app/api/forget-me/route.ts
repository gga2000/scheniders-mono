import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { CREDIT_COOKIE, creditCodeFromCookie } from "@scheniders/shared";
import { isOwnPageWrite } from "@scheniders/shared/same-origin";
import { forgetOrdered } from "@/lib/ordered-before";
import { forgetOrderPages } from "@/lib/order-page";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({ tenant_id: z.string().uuid() });

/**
 * POST /api/forget-me: «مو إنت؟». This phone opens none of the shop's orders
 * any more, is greeted by nobody's name, and holds nobody's credit. The orders
 * themselves stay as they are: whoever has the shop's link still opens them.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!isOwnPageWrite(req.method, req.headers, req.headers.get("host") ?? "")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const tenantId = parsed.data.tenant_id;

  const res = new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  await forgetOrderPages(res, tenantId);
  forgetOrdered(res);
  // On a host several shops share, the one credit it holds may be another shop's.
  if (creditCodeFromCookie(tenantId, req.cookies.get(CREDIT_COOKIE)?.value)) res.cookies.delete(CREDIT_COOKIE);
  return res;
}
