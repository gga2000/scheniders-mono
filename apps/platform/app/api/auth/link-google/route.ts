import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite, SUPPORT_VIEWER_ACCOUNT } from "@/lib/auth/own-page-write";
import { readSignedInSession, signedInWithPasswordJustNow, spendStepUpProof, STEP_UP_REQUIRED } from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

/** No body at all is the same as no proof. */
const bodySchema = z.object({ step_up_token: z.string().min(1).max(200).optional() }).nullable();

/**
 * POST /api/auth/link-google { step_up_token? }: may this session start
 * linking a Google account to the signed-in account (Settings, and the
 * admin's Flow-A link)? A linked Google account is a way back in that a new
 * password does not close, so a stolen session (a phished computer sign-in)
 * must not add one: the owner proves it is them first (lib/auth/step-up.ts)
 * and the proof is spent here, or they signed in with the password moments
 * ago. Answers ok; the browser then starts Supabase's linkIdentity
 * (lib/link-google-client.ts).
 *
 * This holds the app's own Connect button, not the auth server: a thief with
 * the session's token could still call Supabase's link endpoint directly.
 * After a forgot-password reset the new-password page lists the linked
 * accounts, to remove one the owner did not add
 * (components/auth/reset-other-sign-ins.tsx).
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 422 });

    const session = await readSignedInSession(await createSupabaseServerClient());
    if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    if (isSupportViewer(session.user)) {
        return NextResponse.json({ success: false, error: "support_view", message: SUPPORT_VIEWER_ACCOUNT }, { status: 403 });
    }

    const token = body.data?.step_up_token;
    const proven =
        signedInWithPasswordJustNow(session) ||
        (token !== undefined && (await spendStepUpProof(createSupabaseServiceClient(), session, token)) !== null);
    if (!proven) return NextResponse.json({ success: false, error: STEP_UP_REQUIRED }, { status: 403 });

    return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withFailureReport("api/auth/link-google POST", handlePOST);
