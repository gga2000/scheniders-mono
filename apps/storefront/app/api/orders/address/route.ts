import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ADDRESS_MAX, ADDRESS_MIN } from "@/lib/address-limits";
import { addressTokenSchema } from "@/lib/address-request";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  token: addressTokenSchema,
  address: z.string().trim().min(ADDRESS_MIN).max(ADDRESS_MAX),
  /** The customer's pin; inside Iraq, or it is a mistake. */
  pin: z.object({ lat: z.number().min(28).max(38.5), lng: z.number().min(38).max(49.5) }).nullable(),
});

const WINDOW_SECONDS = 600;
/** Loose: Iraqi mobile carriers put many people behind one address. */
const LIMIT_PER_IP = 30;
/** A customer fixes a typo once or twice, not twenty times. */
const LIMIT_PER_LINK = 8;

/**
 * POST /api/orders/address — the customer's answer on an address link.
 * The token is the whole proof: it names one order of one store, expires, and
 * is only ever sent to that order's phone. The answer is kept beside the
 * order for the team to read; nothing on the order itself changes here.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
  const { token, address, pin } = parsed.data;

  const ip = clientIp(request.headers);
  const limits = [
    ...(ip === "unknown" ? [] : [consumeRateLimit(`address:ip:${ip}`, LIMIT_PER_IP, WINDOW_SECONDS, "fail-open")]),
    // Hashed: the limiter table must not hold a working link.
    consumeRateLimit(`address:link:${createHash("sha256").update(token).digest("hex").slice(0, 32)}`, LIMIT_PER_LINK, WINDOW_SECONDS, "fail-open"),
  ];
  const blocked = (await Promise.all(limits)).find((limit) => !limit.allowed);
  if (blocked) {
    return NextResponse.json({ ok: false, error: "busy" }, { status: 429, headers: { "Retry-After": String(blocked.retryAfterSeconds) } });
  }

  const now = new Date().toISOString();
  const { data, error } = await createSupabaseServiceClient()
    .from("order_address_requests")
    .update({ address, lat: pin?.lat ?? null, lng: pin?.lng ?? null, answered_at: now })
    .eq("token", token)
    .gt("expires_at", now)
    .select("order_id");
  if (error) {
    console.error("[api/orders/address]", error.message);
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
  if (data.length === 0) return NextResponse.json({ ok: false, error: "expired" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
