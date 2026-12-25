import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { PERMISSIONS } from "@/lib/permissions";
import { deleteAiPhotos } from "@/lib/product-photos/ai/files";
import { decideTry, photoRefusal } from "@/lib/product-photos/ai/records";
import { decidePhotoEditBody } from "@/lib/product-photos/edits";

export const dynamic = "force-dynamic";

/**
 * POST /api/products/photo-edits/[id] { action }: what the merchant chose.
 *   keep     puts the new photo on the product, and says what it cost.
 *   dismiss  lets this and the other new photos of the same original go.
 *   restore  brings the merchant's own photo back.
 * Works on where the tool has been switched off since, so nobody is left with
 * a photo they cannot take or give back.
 */
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
    const caller = await requireRequestCaller(request, "member", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const allowed = await callerHasPermission(request, caller, PERMISSIONS.EDIT_PRODUCTS, "product-photo-edits");
    if (!allowed.ok) return allowed.response;

    const id = z.uuid().safeParse((await params).id);
    const body = decidePhotoEditBody.safeParse(await request.json().catch(() => null));
    if (!id.success || !body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const decision = await decideTry(caller.tenantId, id.data, body.data.action);
    if (!decision.ok) return photoRefusal(decision.why);
    after(() => deleteAiPhotos(decision.drop));
    return NextResponse.json(decision.answer);
}

export const POST = withFailureReport("api/products/photo-edits/[id] POST", handlePOST);
