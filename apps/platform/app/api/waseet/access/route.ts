import { NextRequest, NextResponse } from "next/server";
import { resolveWaseetMember, waseetAccessFor } from "@/lib/waseet-caller";
import { withFailureReport } from "@/lib/job-monitor";

/**
 * GET /api/waseet/access
 *
 * Whether the caller's store is switched on for the platform Al-Waseet
 * account, and what their role may do with it. Settings › Al-Waseet and
 * Finances › Payouts read it first, so a store that is not switched on is told
 * so instead of being offered buttons that every route refuses (C8). It
 * answers with booleans about the caller's own store only, and never reaches
 * the courier.
 */
async function handleGET(request: NextRequest) {
    const member = await resolveWaseetMember(request);
    if (!member.ok) return member.response;
    return NextResponse.json(
        { success: true, data: waseetAccessFor(member.tenantId, member.role, member.readOnly) },
        { headers: { "Cache-Control": "private, no-store" } },
    );
}

export const GET = withFailureReport("api/waseet/access GET", handleGET);
