import { NextResponse, type NextRequest } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { clearOfferPicture } from "@/lib/product-photos/ai/offer-records";
import { clearOfferPhotoBody } from "@/lib/product-photos/offers";
import { assertNotBlocked, blockedResponseBody, TenantBlockedError } from "@/lib/restrictions";

export const dynamic = "force-dynamic";

/** POST /api/products/photo-edits/offers/clear { offerId }: takes the picture off an offer of the live store. The offer stays. */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const body = clearOfferPhotoBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    try {
        await assertNotBlocked(caller.tenantId, "storefront_writes");
    } catch (error) {
        if (error instanceof TenantBlockedError) return NextResponse.json(blockedResponseBody(error), { status: 423 });
        throw error;
    }
    return NextResponse.json({ bundles: await clearOfferPicture(caller.tenantId, body.data.offerId) });
}

export const POST = withFailureReport("api/products/photo-edits/offers/clear POST", handlePOST);
