import { NextResponse, type NextRequest } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { planReturn } from "@/lib/look-switch/change";
import { readShop } from "@/lib/look-switch/shop";
import { writeLookChange } from "@/lib/look-switch/write";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/store-looks/back: the look the shop had before its last change,
 * as it was, over everything else as it is today. The one it leaves is kept
 * the same way, so back and forth loses nothing. On every plan: it was theirs.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const db = createTypedSupabaseServiceClient();
    const shop = await readShop(db, caller.tenantId);
    if (!shop) return NextResponse.json({ success: false, error: "no_shop" }, { status: 404 });
    return writeLookChange(request, db, caller.tenantId, shop, planReturn);
}

export const POST = withFailureReport("api/store-looks/back POST", handlePOST);
