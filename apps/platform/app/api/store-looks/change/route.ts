import { NextResponse, type NextRequest } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { planChange } from "@/lib/look-switch/change";
import { lookChangeSchema } from "@/lib/look-switch/contract";
import { readFacts, readFreeLook, readShop } from "@/lib/look-switch/shop";
import { writeLookChange } from "@/lib/look-switch/write";
import { planLockedBody, shopHasFeature } from "@/lib/plan-gate";
import { getStoreTemplate } from "@/lib/store-templates";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/store-looks/change { look, how, keep_colors?, keep_product_page?,
 * parts? }: puts a look on the caller's shop. "live" for its customers to see
 * it, "draft" to edit it first; a shop its merchant never opened takes it in
 * the draft either way. What the shop wore is kept whole to go back to
 * (change_store_look, one transaction).
 *
 * The Start plan has one look, the one the first setup recommends for the
 * shop's trade; every other needs store.looks.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const body = lookChangeSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 400 });
    const { look, how, ...choice } = body.data;
    if (getStoreTemplate(look)?.id !== look) return NextResponse.json({ success: false, error: "no_look" }, { status: 404 });

    const db = createTypedSupabaseServiceClient();
    const [shop, plan] = await Promise.all([readShop(db, caller.tenantId), shopHasFeature(db, caller.tenantId, "store.looks")]);
    if (!shop) return NextResponse.json({ success: false, error: "no_shop" }, { status: 404 });
    if (!plan.ok) throw new Error(plan.error);
    if (!plan.allowed && look !== (await readFreeLook(db, shop.trades))) {
        return NextResponse.json({ success: false, ...planLockedBody("store.looks") }, { status: 403 });
    }

    const facts = await readFacts(db, caller.tenantId, shop);
    const options = { keepColors: choice.keep_colors, keepProductPage: choice.keep_product_page, parts: choice.parts };
    return writeLookChange(request, db, caller.tenantId, shop, (today) => planChange(today, look, how, facts, options));
}

export const POST = withFailureReport("api/store-looks/change POST", handlePOST);
