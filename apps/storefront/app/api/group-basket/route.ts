import { NextResponse } from "next/server";
import { z } from "zod";
import { basketCodeSchema } from "@scheniders/shared/basket-link";
import { groupName } from "@scheniders/shared/group-basket";
import { groupPartSchema } from "@scheniders/shared/group-parts";
import { groupMember, joinGroup, leaveGroup, memberCookie, readGroupVersion, savePart, startGroup, type GroupChange } from "@/lib/group-basket";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const tenant_id = z.string().uuid();
const name = z.string().max(200).transform(groupName).refine((said) => said !== "");
/** When this cart changed, counted by the phone: one that arrives late changes nothing. */
const at = z.number().int().positive();

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), tenant_id, name, items: groupPartSchema.min(1), at }),
  z.object({ action: z.literal("join"), tenant_id, code: basketCodeSchema, name }),
  z.object({ action: z.literal("part"), tenant_id, code: basketCodeSchema, items: groupPartSchema, at }),
  z.object({ action: z.literal("leave"), tenant_id, code: basketCodeSchema }),
]);

const WINDOW_SECONDS = 600;
/** A phone saves its part each time its cart changes, and Iraqi mobile carriers put many people behind one address. */
const LIMIT_PER_IP = 300;

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/** The answer that ends this phone's place in the basket `code`. In another tab it may have come into a new one meanwhile: that place stays. */
async function outOf(tenantId: string, code: string, res: NextResponse): Promise<NextResponse> {
  if ((await groupMember(tenantId))?.code === code) res.cookies.set(memberCookie(tenantId, null));
  return res;
}

/** GET /api/group-basket?tenant=…&code=…: whether the basket changed, for a page that shows it. */
export async function GET(request: Request): Promise<NextResponse> {
  const asked = new URL(request.url).searchParams;
  const tenant = tenant_id.safeParse(asked.get("tenant"));
  const code = basketCodeSchema.safeParse(asked.get("code"));
  if (!tenant.success || !code.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const now = await readGroupVersion(tenant.data, code.data);
    return now ? NextResponse.json(now, NO_STORE) : NextResponse.json({ error: "none" }, { status: 404, ...NO_STORE });
  } catch (error) {
    console.error("[api/group-basket]", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

/**
 * POST /api/group-basket: a phone starts a basket with its cart, comes into
 * one, saves its cart as its part, or leaves. 200 { group }; 204 left; 409
 * { closed } it was ordered or its time is over; 422 { full }.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const body = parsed.data;

  const ip = clientIp(request.headers);
  const limit = ip === "unknown" ? null : await consumeRateLimit(`group-basket:ip:${ip}`, LIMIT_PER_IP, WINDOW_SECONDS, "fail-open");
  if (limit && !limit.allowed) {
    return NextResponse.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }

  let change: GroupChange;
  try {
    switch (body.action) {
      case "start":
        change = await startGroup(body.tenant_id, body.name, body.items, body.at);
        break;
      case "join":
        change = await joinGroup(body.tenant_id, body.code, body.name);
        break;
      case "part":
        change = await savePart(body.tenant_id, body.code, body.items, body.at);
        break;
      case "leave":
        await leaveGroup(body.tenant_id, body.code);
        return await outOf(body.tenant_id, body.code, new NextResponse(null, { status: 204 }));
    }
  } catch (error) {
    console.error(`[api/group-basket] ${body.action}`, error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }

  switch (change.kind) {
    case "in": {
      const res = NextResponse.json({ group: change.group });
      res.cookies.set(memberCookie(body.tenant_id, change.member));
      return res;
    }
    case "closed": {
      const res = NextResponse.json({ closed: change.why }, { status: 409 });
      return body.action === "part" ? outOf(body.tenant_id, body.code, res) : res;
    }
    case "full":
      return NextResponse.json({ full: true }, { status: 422 });
  }
}
