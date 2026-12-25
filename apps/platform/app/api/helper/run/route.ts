import { NextRequest, NextResponse } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { readHelperStatus } from "@/lib/helper/access";
import { helperCaller } from "@/lib/helper/caller";
import { helperRunSchema, type HelperRunReply } from "@/lib/helper/protocol";
import { runChange } from "@/lib/helper/run-change";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";

/** The person tapped a card: run exactly the change it showed (lib/helper/run-change.ts). */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const signedIn = await requireRequestCaller(request, "member", { refuseWhileLocked: true });
    if (!signedIn.ok) return signedIn.response;

    const body = helperRunSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const status = await readHelperStatus(signedIn.tenantId);
    const reply: HelperRunReply = status.on ? await runChange(helperCaller(request, signedIn), body.data.token) : { ok: false, error: "off" };
    return NextResponse.json(reply);
}

export const POST = withFailureReport("api/helper/run POST", handlePOST);
