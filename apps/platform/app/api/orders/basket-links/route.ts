import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { renewBasketLink, sendBasketLink } from "@/lib/orders/basket-links";
import { PERMISSIONS } from "@/lib/permissions";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { assertNotBlocked, blockedResponseBody, TenantBlockedError } from "@/lib/restrictions";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/** Far above what a shop's team sends in a day; it stops a script. */
const SENDS_PER_DAY = 500;
const DAY_SECONDS = 24 * 60 * 60;

const bodySchema = z.discriminatedUnion("action", [
    z.object({ action: z.literal("send"), id: z.uuid(), draft: z.unknown(), credit: z.number().int().min(0) }),
    z.object({ action: z.literal("renew"), id: z.uuid() }),
]);

/** The answer's status for each reason a basket is not sent. */
const REFUSED = { ordered: 409, gone: 409, invalid: 400 } as const;

/**
 * POST /api/orders/basket-links: «دزها سلة للزبون» in the New order window.
 * Saves the form as a basket and answers with its link ("send"), or gives a
 * sent one three more days ("renew"). Nothing is sent from here: the team
 * sends the link from its own WhatsApp. Both are safe to ask twice: the form
 * makes the basket's id, so a repeat finds the same row and the same link.
 */
async function handlePOST(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    const permission = await callerHasPermission(request, caller, PERMISSIONS.CREATE_ORDERS, "basket-links");
    if (!permission.ok) return permission.response;
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });

    const { tenantId, userId } = caller;
    try {
        await assertNotBlocked(tenantId, "new_orders");
    } catch (err) {
        if (err instanceof TenantBlockedError) return NextResponse.json({ success: false, ...blockedResponseBody(err) }, { status: 423 });
        throw err;
    }
    const limit = await consumeRateLimit(`basket-links:${tenantId}`, SENDS_PER_DAY, DAY_SECONDS);
    if (!limit.allowed) return NextResponse.json({ success: false, error: "too_many" }, { status: 429, headers: rateLimitHeaders(limit, SENDS_PER_DAY) });

    const db = createTypedSupabaseServiceClient();
    const asked = { tenantId, id: body.data.id, host: request.nextUrl.host, now: Date.now() };
    const result = body.data.action === "send"
        ? await sendBasketLink(db, { ...asked, userId, form: body.data.draft, credit: body.data.credit })
        : await renewBasketLink(db, asked);
    if (result.ok) return NextResponse.json({ success: true, basket: result.basket });
    return NextResponse.json(
        { success: false, error: result.reason, ...("order" in result ? { order: result.order } : {}) },
        { status: REFUSED[result.reason] },
    );
}

export const POST = withFailureReport("api/orders/basket-links POST", handlePOST);
