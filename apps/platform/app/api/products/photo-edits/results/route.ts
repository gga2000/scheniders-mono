import { NextResponse, type NextRequest } from "next/server";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { PERMISSIONS } from "@/lib/permissions";
import { photosOn } from "@/lib/product-photos/ai/offered";
import { decidePhotoResult, photoRefusal, readPhotoResults } from "@/lib/product-photos/ai/records";
import { decidePhotoResultBody } from "@/lib/product-photos/results";

export const dynamic = "force-dynamic";

const BUCKET = "product-photo-results";

/** GET /api/products/photo-edits/results: every new main photo of the shop, with the visitors and orders before it and since. */
async function handleGET(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "member", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const allowed = await callerHasPermission(request, caller, PERMISSIONS.EDIT_PRODUCTS, BUCKET);
    if (!allowed.ok) return allowed.response;
    return NextResponse.json(photosOn(caller.tenantId) ? await readPhotoResults(caller.tenantId) : []);
}

/** POST /api/products/photo-edits/results { id, action }: starts or stops the fair test of a new photo, or brings the one before it back. It costs nothing. */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "member", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const allowed = await callerHasPermission(request, caller, PERMISSIONS.EDIT_PRODUCTS, BUCKET);
    if (!allowed.ok) return allowed.response;

    const body = decidePhotoResultBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    // A photo can come back, and a test stop, where the tool was switched off since.
    if (body.data.action === "test" && !photosOn(caller.tenantId)) return photoRefusal("off");
    const answer = await decidePhotoResult(caller.tenantId, body.data);
    return answer.ok ? NextResponse.json({}) : photoRefusal(answer.why);
}

export const GET = withFailureReport("api/products/photo-edits/results GET", handleGET);
export const POST = withFailureReport("api/products/photo-edits/results POST", handlePOST);
