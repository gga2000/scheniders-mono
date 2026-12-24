import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { clientIp } from "@/lib/rate-limit";
import { isLikelyBot } from "@/lib/bot-user-agent";
import { phoneOf, SLOWEST_MS, SPEED_PAGES, speedStep } from "@/lib/store-speed";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// One page load's waits from components/speed-beacon.tsx, added to the daily
// counts in store_speed_daily. The address only spends a one-minute window
// against floods; it is not stored with the numbers.

const wait = z.number().positive().max(SLOWEST_MS).transform(speedStep);
const bodySchema = z.object({
  page: z.enum(SPEED_PAGES),
  first_view: wait.optional(),
  main_view: wait.optional(),
  ready: wait,
  early_tap: z.boolean().transform(Number),
});

export async function POST(req: Request): Promise<NextResponse> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const userAgent = req.headers.get("user-agent");
  if (userAgent && !isLikelyBot(userAgent)) {
    const { page, ...steps } = parsed.data;
    const ip = clientIp(req.headers);
    const { error } = await createSupabaseServiceClient().rpc("record_store_speed", {
      _page: page,
      _phone: phoneOf(userAgent),
      _steps: steps,
      ...(ip !== "unknown" ? { _ip_key: `speed:ip:${ip}` } : {}),
    });
    if (error) console.error("[speed] record failed:", error);
  }
  return new NextResponse(null, { status: 204 });
}
