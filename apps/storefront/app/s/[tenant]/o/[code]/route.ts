import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isLikelyBot } from "@/lib/bot-user-agent";
import { isOfferCode, keyCookie, readOfferKey } from "@/lib/offer-key";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { requireStoreTenant } from "@/lib/route-guards";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Links opened from one address (a café shares one): past this they still
 *  open, they only stop being counted. */
const VISITS_PER_CALLER_PER_10_MIN = 30;

/**
 * A code's own link: /o/SARA, for a creator's bio or an ad. It remembers the
 * code for this shopper, counts the visitor once per code, and opens the
 * product the merchant chose (or the home page) with the ad's own parameters
 * kept. An unknown code opens the store as if the link had none; an ended one
 * is remembered so the store can say it ended.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ tenant: string; code: string }> }): Promise<NextResponse> {
  const { tenant: tenantParam, code } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const base = req.headers.get("x-store-base") ?? `/s/${tenantParam}`;
  const svc = createSupabaseServiceClient();
  const answer = isOfferCode(code) ? await readOfferKey(svc, tenant.id, code) : null;

  // Relative, so the shopper stays on the host they opened.
  const path = answer?.landingSlug ? `${base}/products/${encodeURIComponent(answer.landingSlug)}` : base || "/";
  const res = new NextResponse(null, { status: 302, headers: { Location: `${path}${req.nextUrl.search}`, "Cache-Control": "no-store" } });
  if (!answer) return res;
  res.cookies.set(keyCookie(tenant.id, answer.code));

  const visitor = z.string().uuid().safeParse(req.cookies.get("sb_vid")?.value).data;
  if (visitor && !isLikelyBot(req.headers.get("user-agent"))) {
    const ip = clientIp(req.headers);
    after(async () => {
      const room = await consumeRateLimit(`offer-visit:ip:${tenant.id}:${ip}`, VISITS_PER_CALLER_PER_10_MIN, 600, "fail-open");
      if (!room.allowed) return;
      const { error } = await svc
        .from("offer_code_visits")
        .upsert({ code_id: answer.codeId, visitor, tenant_id: tenant.id }, { onConflict: "code_id,visitor", ignoreDuplicates: true });
      if (error) console.error("[offer-link] visit not counted:", error.message);
    });
  }
  return res;
}
