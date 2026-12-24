import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { PERMISSIONS } from "@/lib/permissions";
import { loadPrimeLink } from "@/lib/prime/connection";
import { closePrimeDelivered } from "@/lib/prime/close-delivered";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ orderId: z.string().uuid() });

/**
 * POST /api/prime/close-delivered — a person confirms an order Prime
 * delivered in part or at another price. Body: { orderId }. Only our order
 * changes; nothing is sent to Prime.
 */
async function handlePOST(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    const permission = await callerHasPermission(request, caller, PERMISSIONS.EDIT_ORDERS, "prime-close-delivered");
    if (!permission.ok) return permission.response;
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    const db = createSupabaseServiceClient();
    const link = await loadPrimeLink(db, caller.tenantId);
    const result = await closePrimeDelivered(db, link?.client ?? null, caller.tenantId, parsed.data.orderId, caller.userId);
    if (!result.ok) return NextResponse.json({ success: false, error: result.reason }, { status: result.reason === "not_found" ? 404 : 409 });
    return NextResponse.json({ success: true, status: result.status });
}

export const POST = withFailureReport("api/prime/close-delivered POST", handlePOST);
