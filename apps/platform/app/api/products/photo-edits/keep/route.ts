import { after, NextResponse, type NextRequest } from "next/server";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { PERMISSIONS } from "@/lib/permissions";
import { deleteAiPhotos } from "@/lib/product-photos/ai/files";
import { keepTries, photoRefusal } from "@/lib/product-photos/ai/records";
import { keepPhotoEditsBody } from "@/lib/product-photos/edits";

export const dynamic = "force-dynamic";

/**
 * POST /api/products/photo-edits/keep { ids }: puts the photos of one set that
 * the merchant ticked on the product, together, and lets the rest of the set
 * go. Says what they cost. As with one photo, it works on where the tool has
 * been switched off since.
 */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "member", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const allowed = await callerHasPermission(request, caller, PERMISSIONS.EDIT_PRODUCTS, "product-photo-edits");
    if (!allowed.ok) return allowed.response;

    const body = keepPhotoEditsBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const decision = await keepTries(caller.tenantId, body.data.ids);
    if (!decision.ok) return photoRefusal(decision.why);
    after(() => deleteAiPhotos(decision.drop));
    return NextResponse.json(decision.answer);
}

export const POST = withFailureReport("api/products/photo-edits/keep POST", handlePOST);
