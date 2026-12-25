import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isLikelyBot } from "@/lib/bot-user-agent";
import { PIECE_CODE_MAX } from "@/lib/piece-check";
import { currentVisitorKey } from "@/lib/price-tests";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// A phone looked at a sold piece (components/piece-check/piece-checked.tsx).
// Counted here and not when the page is read, so a chat's link preview is not
// a phone. A phone is known by the store's own visitor cookie, kept as a
// one-way mark per piece; one without it is not counted, or every reload of
// it would be a new phone. Clearing the cookie makes a new phone, so the
// database takes only a few a day from one address (public.count_piece_check).

const bodySchema = z.object({ tenant_id: z.string().uuid(), code: z.string().trim().min(1).max(PIECE_CODE_MAX) });

/** Per caller address, per hour: a carrier puts many phones behind one. */
const LOOKS_PER_CALLER_PER_HOUR = 60;

export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const { tenant_id: tenantId, code } = parsed.data;
  const visitorKey = await currentVisitorKey();
  if (!visitorKey || isLikelyBot(req.headers.get("user-agent"))) return new NextResponse(null, { status: 204 });

  const address = clientIp(req.headers);
  const room = await consumeRateLimit(`piece-check:count:${tenantId}:${address}`, LOOKS_PER_CALLER_PER_HOUR, 3600, "fail-closed");
  if (room.allowed) {
    const { error } = await createSupabaseServiceClient().rpc("count_piece_check", { _tenant_id: tenantId, _code: code, _visitor: visitorKey, _address: address });
    if (error) console.error("[piece-check] look not counted:", error.message);
  }
  return new NextResponse(null, { status: 204 });
}
