import { after, NextResponse, type NextRequest } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { planLockedBody, shopHasFeature } from "@/lib/plan-gate";
import { deleteAiPhotos } from "@/lib/product-photos/ai/files";
import { keepOfferTry } from "@/lib/product-photos/ai/offer-records";
import { photoRefusal } from "@/lib/product-photos/ai/records";
import { keepOfferPhotoBody } from "@/lib/product-photos/offers";
import { assertNotBlocked, blockedResponseBody, TenantBlockedError } from "@/lib/restrictions";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/products/photo-edits/offers/keep { id, offerId, priceIqd }: puts
 * an offer's picture on the live store, for an admin of the shop. Without an
 * `offerId` the offer itself is made, which needs a plan that has offers.
 */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    const body = keepOfferPhotoBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    try {
        await assertNotBlocked(caller.tenantId, "storefront_writes");
    } catch (error) {
        if (error instanceof TenantBlockedError) return NextResponse.json(blockedResponseBody(error), { status: 423 });
        throw error;
    }
    if (body.data.offerId === null) {
        const plan = await shopHasFeature(createTypedSupabaseServiceClient(), caller.tenantId, "store.growth");
        if (!plan.ok) throw new Error(plan.error);
        if (!plan.allowed) return NextResponse.json(planLockedBody("store.growth"), { status: 403 });
    }

    const decision = await keepOfferTry(caller.tenantId, body.data);
    if (!decision.ok) return photoRefusal(decision.why);
    after(() => deleteAiPhotos(decision.drop));
    return NextResponse.json(decision.answer);
}

export const POST = withFailureReport("api/products/photo-edits/offers/keep POST", handlePOST);
