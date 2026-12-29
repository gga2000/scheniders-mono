import { NextResponse, type NextRequest } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { env } from "@/lib/env";
import { withFailureReport } from "@/lib/job-monitor";
import { buyPack, photoRefusal } from "@/lib/product-photos/ai/records";
import { buyPhotoPackBody } from "@/lib/product-photos/edits";
import { allowlistIncludes, parseTenantAllowlist } from "@/lib/tenant-allowlist";

export const dynamic = "force-dynamic";

/**
 * POST /api/products/photo-edits/packs { id, photos }: buys a pack of photos
 * from the shop's wallet, for an admin of the shop only. The same id sent
 * again buys nothing more. Where the tool is switched off nothing is sold.
 */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    const body = buyPhotoPackBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    if (!allowlistIncludes(parseTenantAllowlist(env.AI_PHOTO_TENANT_IDS), caller.tenantId)) return photoRefusal("off");

    const answer = await buyPack(caller, body.data.id, body.data.photos);
    return answer.ok ? NextResponse.json({ packLeft: answer.pack_left }) : photoRefusal(answer.why);
}

export const POST = withFailureReport("api/products/photo-edits/packs POST", handlePOST);
