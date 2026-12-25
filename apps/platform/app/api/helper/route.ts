import { NextRequest, NextResponse } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { readHelperStatus } from "@/lib/helper/access";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";

/** Whether this shop has the helper, and how much of its month is used. */
async function handleGET(request: NextRequest): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    // A look-only support view cannot ask, so it sees no button.
    if (caller.readOnly) return NextResponse.json({ on: false, used: 0, limit: 0 });
    return NextResponse.json(await readHelperStatus(caller.tenantId));
}

export const GET = withFailureReport("api/helper GET", handleGET);
