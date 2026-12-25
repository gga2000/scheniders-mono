import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { clientIp } from "@/lib/rate-limit";
import { isLikelyBot } from "@/lib/bot-user-agent";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// What a visit adds to the page's block counts, from components/blocks-beacon.tsx:
// the blocks it reached and the ones it tapped. Like /api/events it is open to
// anyone, so record_storefront_blocks checks the store is live, spends a
// window per visitor and per address, and caps how many names a day can hold.
// The visitor and the address only spend their windows; neither is stored
// with the numbers.

/** More blocks than any page has. */
const MAX_BLOCKS = 80;
const blockIds = z.array(z.string().min(1).max(64)).max(MAX_BLOCKS);
const bodySchema = z.object({
  tenant_id: z.string().uuid(),
  page: z.string().min(1).max(128),
  visit: z.boolean(),
  reached: blockIds,
  tapped: blockIds,
});
/** The proxy mints a UUID; anything else did not come from it. */
const visitorKeySchema = z.string().uuid();

const NO_CONTENT = (): NextResponse => new NextResponse(null, { status: 204 });

export async function POST(req: Request): Promise<NextResponse> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const visitor = visitorKeySchema.safeParse((await cookies()).get("sb_vid")?.value);
  if (!visitor.success || isLikelyBot(req.headers.get("user-agent"))) return NO_CONTENT();

  const { tenant_id, page, visit, reached, tapped } = parsed.data;
  const ip = clientIp(req.headers);
  const { error } = await createSupabaseServiceClient().rpc("record_storefront_blocks", {
    _tenant_id: tenant_id,
    _page: page,
    _visit: visit,
    _reached: reached,
    _tapped: tapped,
    _visitor_limit_key: `blocks:visitor:${tenant_id}:${visitor.data}`,
    ...(ip !== "unknown" ? { _ip_key: `blocks:ip:${ip}` } : {}),
  });
  if (error) console.error("[blocks] record failed:", error);
  return NO_CONTENT();
}
