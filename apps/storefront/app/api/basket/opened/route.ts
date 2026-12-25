import { NextResponse } from "next/server";
import { z } from "zod";
import { basketCodeSchema } from "@scheniders/shared/basket-link";
import { isLikelyBot } from "@/lib/bot-user-agent";
import { isDraftViewRequest } from "@/lib/draft-view";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ tenant_id: z.string().uuid(), code: basketCodeSchema });

/**
 * POST /api/basket/opened: the customer is looking at the basket the team sent
 * them (/b/<code>), so the team's list says «فتحها». Sent by the page itself:
 * a chat app that only fetches it for the preview runs no script.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { tenant_id, code } = body.data;
  if (!isLikelyBot(req.headers.get("user-agent")) && !(await isDraftViewRequest(tenant_id))) {
    const { error } = await createSupabaseServiceClient().rpc("basket_link_opened", { p_tenant_id: tenant_id, p_code: code });
    if (error) console.error("[api/basket/opened]", error.message);
  }
  return new NextResponse(null, { status: 204 });
}
