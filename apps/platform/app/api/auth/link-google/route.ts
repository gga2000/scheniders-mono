import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite, SUPPORT_VIEWER_ACCOUNT } from "@/lib/auth/own-page-write";
import { readSignedInSession, releaseStepUpProof, signedInWithPasswordJustNow, spendStepUpProof, STEP_UP_REQUIRED } from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

/** No body at all is the same as no proof. */
const bodySchema = z.object({ step_up_token: z.string().min(1).max(200).optional() }).nullable();

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/**
 * The database's permission for this account to gain a Google sign-in whose
 * email is not the account's own (or is missing or unverified), for the next
 * 5 minutes (the OAuth round trip; migration 20261129190420: a trigger on
 * auth.identities spends it, and refuses such an identity without one). The
 * account's expired rows go first.
 */
async function allowGoogleLink(service: ServiceClient, userId: string): Promise<void> {
    const { error: sweepError } = await service.from("auth_identity_links").delete().eq("user_id", userId).lt("expires_at", new Date().toISOString());
    if (sweepError) throw new Error(`expired identity links not cleared: ${sweepError.message}`);
    const { error } = await service.from("auth_identity_links").insert({ user_id: userId });
    if (error) throw new Error(`Google link not allowed: ${error.message}`);
}

/**
 * POST /api/auth/link-google { step_up_token? }: may this session start
 * linking a Google account to the signed-in account (Settings, and the
 * admin's Flow-A link)? A linked Google account is a way back in that a new
 * password does not close, so a stolen session (a phished computer sign-in)
 * must not add one: the owner proves it is them first (lib/auth/step-up.ts)
 * and the proof is spent here, or they signed in with the password moments
 * ago. Answers ok once the database's permission is written; the browser
 * then starts Supabase's linkIdentity (lib/link-google-client.ts).
 *
 * The database holds the auth server to it too: a Google account whose email
 * is not the account's own is linked only within 5 minutes of this route's
 * permission, so a thief with the session's token cannot link their own
 * Google straight on the auth server and then move the account to its email
 * (migration 20261129190420). A Google account with the account's own email,
 * verified by Google, links either way, as Supabase's automatic linking does. After a
 * forgot-password reset the new-password page lists the linked accounts, to
 * remove one the owner did not add (components/auth/reset-other-sign-ins.tsx).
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

    const service = createSupabaseServiceClient();
    const token = body.data?.step_up_token;
    let proofId: string | null = null;
    if (!signedInWithPasswordJustNow(session)) {
        proofId = token === undefined ? null : await spendStepUpProof(service, session, token);
        if (!proofId) return NextResponse.json({ success: false, error: STEP_UP_REQUIRED }, { status: 403 });
    }

    try {
        await allowGoogleLink(service, session.user.id);
    } catch (linkError) {
        // Nothing was allowed, so the proof can be used for the next try.
        if (proofId) await releaseStepUpProof(service, proofId);
        throw linkError;
    }
    return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withFailureReport("api/auth/link-google POST", handlePOST);
