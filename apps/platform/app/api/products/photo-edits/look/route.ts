import { NextResponse, type NextRequest } from "next/server";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { PERMISSIONS } from "@/lib/permissions";
import { photosOn } from "@/lib/product-photos/ai/offered";
import { photoRefusal, saveShopLook } from "@/lib/product-photos/ai/records";
import { saveShopLookBody } from "@/lib/product-photos/shop-look";

export const dynamic = "force-dynamic";

/** POST /api/products/photo-edits/look { background, place, words, turn, feel }: the look every new photo of the shop gets. */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireMeteredCaller(request, {
        bucket: "product-photo-look",
        limit: 60,
        windowSeconds: 3600,
        permission: PERMISSIONS.EDIT_PRODUCTS,
        refuseWhileLocked: true,
    });
    if (!caller.ok) return caller.response;

    const body = saveShopLookBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    if (!photosOn(caller.tenantId)) return photoRefusal("off");
    await saveShopLook(caller, body.data);
    return NextResponse.json({ shopLook: body.data });
}

export const POST = withFailureReport("api/products/photo-edits/look POST", handlePOST);
