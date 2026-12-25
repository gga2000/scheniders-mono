import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { CREDIT_COOKIE, creditCodeFromCookie, normalizeIraqiMobile } from "@scheniders/shared";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// What sorry credit waits for the holder of a credit link (/c/<code>). The
// code comes from the cookie that link set: without it there is no answer, so
// nobody can walk phone numbers here. A number is compared only with the
// link's own ("is this the one it waits on?"). POST: the body carries a phone.

const bodySchema = z.object({ tenant_id: z.string().uuid(), phone: z.string().max(40).optional() });

/** Per caller address, per minute: the form asks again as the number is typed. */
const ASKS_PER_CALLER_PER_MIN = 20;

export interface CreditAnswer {
  /** Waiting on the link's number, IQD. */
  left: number;
  /** The number sent is the one it waits on. */
  samePhone: boolean;
}

const NOTHING: CreditAnswer = { left: 0, samePhone: false };

export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const { tenant_id: tenantId, phone } = parsed.data;
  const code = creditCodeFromCookie(tenantId, req.cookies.get(CREDIT_COOKIE)?.value);
  if (!code) return NextResponse.json(NOTHING);

  const room = await consumeRateLimit(`credit:ip:${tenantId}:${clientIp(req.headers)}`, ASKS_PER_CALLER_PER_MIN, 60, "fail-closed");
  if (!room.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const { data, error } = await createSupabaseServiceClient().rpc("customer_credit_by_link", {
    _tenant_id: tenantId,
    _code: code,
    _phone: (phone && normalizeIraqiMobile(phone)) || "",
  });
  if (error) {
    console.error("[credit] read failed:", error.message);
    return NextResponse.json({ error: "Try again shortly" }, { status: 503 });
  }
  const row = data?.[0];
  return NextResponse.json(row ? ({ left: row.left_iqd, samePhone: row.same_phone } satisfies CreditAnswer) : NOTHING);
}
