import { NextResponse, type NextRequest } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { editorPreviewToken } from "@/lib/editor-preview-token";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";

/**
 * GET /api/store-config-v2/preview-token: a fresh pass to the preview of the
 * caller's own shop, for an editor left open longer than its first pass
 * lasts. Open to whoever the editor opens for (any member); the shop comes
 * from the session and is named in the answer, so an editor still open on
 * another shop leaves the pass alone.
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    return NextResponse.json({
        success: true,
        data: { tenant_id: caller.tenantId, token: editorPreviewToken(caller.tenantId) },
    });
}

export const GET = withFailureReport("api/store-config-v2/preview-token GET", handleGET);
