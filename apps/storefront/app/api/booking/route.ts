import { NextResponse } from "next/server";
import { z } from "zod";
import { readAvailability, submitBooking } from "@/lib/booking-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const tenantParam = z.string().uuid();
const NO_STORE = { "Cache-Control": "no-store" };

/**
 * The store's free-time inputs (staff and booked intervals ahead). Pages are
 * cached, so the booking sections read this after mount. Times and staff ids
 * only: no shopper's name or phone ever leaves the server.
 */
export async function GET(req: Request): Promise<NextResponse> {
  const tenantId = tenantParam.safeParse(new URL(req.url).searchParams.get("tenant_id"));
  if (!tenantId.success) return NextResponse.json({ error: "المعلومات مو صحيحة. راجعها وجرّب مرة ثانية." }, { status: 400, headers: NO_STORE });
  try {
    const availability = await readAvailability(tenantId.data);
    if (!availability) return NextResponse.json({ error: "المحل مو موجود" }, { status: 404, headers: NO_STORE });
    return NextResponse.json(availability, { headers: NO_STORE });
  } catch (e) {
    console.error("[api/booking] availability failed:", e);
    return NextResponse.json({ error: "ما كدرنا نحمّل الأوقات. جرّب مرة ثانية." }, { status: 503, headers: NO_STORE });
  }
}

/**
 * Book one time. 200 booked; 409 the time went meanwhile (with the next free
 * times); 429 too many; 503 the database did not answer, so the same request
 * (same idempotency key) may be sent again; 422 anything the shopper fixes.
 */
export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "المعلومات مو صحيحة. راجعها وجرّب مرة ثانية." }, { status: 400 });
  }
  try {
    const result = await submitBooking(body);
    if (result.success) return NextResponse.json(result, { status: 200 });
    if (result.taken) return NextResponse.json(result, { status: 409 });
    if (result.retryAfterSeconds !== undefined) {
      return NextResponse.json(result, { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } });
    }
    return NextResponse.json(result, { status: result.retryable ? 503 : 422 });
  } catch (e) {
    console.error("[api/booking]", e);
    return NextResponse.json({ success: false, error: "ما كدرنا نثبّت الحجز. جرّب مرة ثانية." }, { status: 500 });
  }
}
