import { NextResponse } from "next/server";
import { z } from "zod";
import { IRAQ_GOVERNORATES, toOmsGovernorateCode, type GovernorateCode } from "@scheniders/shared";
import type { FoundPlace } from "@scheniders/shared/address-text";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const GOVERNORATE_CODES = IRAQ_GOVERNORATES.map((g) => g.code) as [GovernorateCode, ...GovernorateCode[]];

/** The words readAddress (@scheniders/shared/address-text) kept of an address. */
const bodySchema = z.object({
  where: z.string().trim().min(1).max(500),
  street: z.string().trim().max(500),
  /** Named in the text, or picked by the shopper. */
  governorate: z.enum(GOVERNORATE_CODES).nullable(),
});

const WINDOW_SECONDS = 600;
/** An address asks 2 to 6 times while it is typed, and Iraqi mobile carriers put many people behind one address. */
const LIMIT_PER_IP = 300;

/**
 * POST /api/address/find: the places of Iraq an address names, for the order
 * forms' address box (helpers/use-address-finder in @scheniders/sections).
 * POST, so what a shopper types is never in an address or a log. Reads the
 * public places list only: no shop, customer or order.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { where, street, governorate } = parsed.data;

  const ip = clientIp(request.headers);
  const limit = ip === "unknown" ? null : await consumeRateLimit(`address-find:ip:${ip}`, LIMIT_PER_IP, WINDOW_SECONDS, "fail-open");
  if (limit && !limit.allowed) {
    return NextResponse.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }

  const { data, error } = await createSupabaseServiceClient().rpc("iraq_find_address", {
    p_text: where,
    p_street: street,
    p_governorate_code: governorate ? toOmsGovernorateCode(governorate) : undefined,
  });
  if (error) {
    console.error("[api/address/find]", error.message);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ places: data satisfies FoundPlace[] }, { headers: { "Cache-Control": "no-store" } });
}
