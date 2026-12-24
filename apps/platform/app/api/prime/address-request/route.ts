import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { PERMISSIONS } from "@/lib/permissions";
import { createPrimeAddressLink, loadPrimeAddressAnswers } from "@/lib/prime/address-request";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ orderId: z.string().uuid() });

/** GET /api/prime/address-request — the addresses the caller's customers sent back through their links. */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    return NextResponse.json({ success: true, answers: await loadPrimeAddressAnswers(createSupabaseServiceClient(), caller.tenantId, Date.now()) });
}

/**
 * POST /api/prime/address-request — the link one order's customer writes the
 * right address on. Body: { orderId }. Nothing is sent from here: the team
 * sends the link from its own WhatsApp.
 */
async function handlePOST(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    const permission = await callerHasPermission(request, caller, PERMISSIONS.EDIT_ORDERS, "prime-address-request");
    if (!permission.ok) return permission.response;
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    const url = await createPrimeAddressLink(createSupabaseServiceClient(), caller.tenantId, parsed.data.orderId, caller.userId, request.nextUrl.host, Date.now());
    if (url === null) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    return NextResponse.json({ success: true, url });
}

export const GET = withFailureReport("api/prime/address-request GET", handleGET);
export const POST = withFailureReport("api/prime/address-request POST", handlePOST);
