import { NextResponse } from "next/server";
import { isLikelyBot } from "@/lib/bot-user-agent";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { shopAnswerSchema, shopCallSchema } from "@/lib/shop-link/calls";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const WINDOW_SECONDS = 3600;
/** What one shop's page can say in an hour: every one of these but `seen` rings at the merchant's. */
const LIMIT_PER_LINK = 60;
/** Codes one address can try. Carriers put many people behind one, and each code is 96 random bits. */
const LIMIT_PER_IP = 600;

const reply = (body: object, status = 200, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/**
 * POST /api/shop-link: a wholesale shop on its own page opened it, sends a list
 * or takes one back, or answers
 * for its account or for a plan. 200 { ok: true } or { ok:
 * false, reason }; the database checks the code, the prices and the balance on
 * every call.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const parsed = shopCallSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "invalid" }, 400);
  const call = parsed.data;
  // A chat app that opens the link to draw its preview is not the shop.
  if (call.say === "seen" && isLikelyBot(request.headers.get("user-agent"))) return reply({ ok: true });

  const rooms = await Promise.all([
    consumeRateLimit(`shop-link:${call.say === "seen" ? "seen" : "say"}:${call.tenant_id}:${call.code}`, LIMIT_PER_LINK, WINDOW_SECONDS, "fail-open"),
    consumeRateLimit(`shop-link:ip:${clientIp(request.headers)}`, LIMIT_PER_IP, WINDOW_SECONDS, "fail-open"),
  ]);
  const full = rooms.find((room) => !room.allowed);
  if (full) return reply({ error: "busy" }, 429, { "Retry-After": String(full.retryAfterSeconds) });

  const db = createSupabaseServiceClient();
  const link = { p_tenant_id: call.tenant_id, p_code: call.code };
  const send = () => {
    switch (call.say) {
      case "seen":
        return db.rpc("wholesale_link_say", { ...link, p_what: call.say });
      case "agree":
      case "differ":
        return db.rpc("wholesale_link_say", { ...link, p_what: call.say, p_balance: call.balance });
      case "ask":
        return db.rpc("wholesale_link_ask", { ...link, p_id: call.id, p_items: call.items, p_note: call.note });
      case "drop":
        return db.rpc("wholesale_link_drop_ask", { ...link, p_ask_id: call.id });
      case "plan":
        return db.rpc("wholesale_link_plan", { ...link, p_id: call.id });
    }
  };
  const { data, error } = await send();
  const answer = shopAnswerSchema.safeParse(data);
  if (error || !answer.success) {
    console.error(`[api/shop-link] ${call.say}:`, error?.message ?? "an answer that cannot be read");
    return reply({ error: "failed" }, 500);
  }
  return reply(answer.data);
}
