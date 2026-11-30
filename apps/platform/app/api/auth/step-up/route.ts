import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { PASSWORD_MAX_LENGTH } from "@/lib/password-policy";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite, SUPPORT_VIEWER_ACCOUNT } from "@/lib/auth/own-page-write";
import { checkAccountPassword, issueStepUpProof, readSignedInSession, STEP_UP_PROOF_SECONDS, stepUpMethods } from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

/**
 * A few tries for the owner who mistypes; a thief holding a stolen session
 * gets no more guesses at the password than that.
 */
const PASSWORD_TRIES = 5;
const PASSWORD_WINDOW_SECONDS = 15 * 60;

const passwordSchema = z.object({ password: z.string().min(1).max(PASSWORD_MAX_LENGTH) });

/** GET /api/auth/step-up: how the signed-in account can prove it is them (lib/auth/step-up.ts). */
async function handleGET(): Promise<NextResponse> {
    const session = await readSignedInSession(await createSupabaseServerClient());
    if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    if (isSupportViewer(session.user)) {
        return NextResponse.json({ success: false, error: "support_view", message: SUPPORT_VIEWER_ACCOUNT }, { status: 403 });
    }
    const methods = await stepUpMethods(createSupabaseServiceClient(), session.user);
    return NextResponse.json({ success: true, data: methods }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * POST /api/auth/step-up { password }: the account's current password, checked
 * by the auth server. Right, it answers a step-up token for this session,
 * good for 5 minutes, once, for adding a passkey or setting a new password.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const parsed = passwordSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 422 });

    const session = await readSignedInSession(await createSupabaseServerClient());
    if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    if (isSupportViewer(session.user)) {
        return NextResponse.json({ success: false, error: "support_view", message: SUPPORT_VIEWER_ACCOUNT }, { status: 403 });
    }

    // Closed when the limiter is down: unlike the other limits, this one
    // stands between a stolen session and unlimited password guesses.
    const limit = await consumeRateLimit(`step-up-password:${session.user.id}`, PASSWORD_TRIES, PASSWORD_WINDOW_SECONDS);
    if (limit.error) throw new Error(`Rate limiter unavailable: ${limit.error}`);
    if (!limit.allowed) {
        return NextResponse.json({ success: false, error: "too_many" }, { status: 429, headers: rateLimitHeaders(limit, PASSWORD_TRIES) });
    }

    const check = await checkAccountPassword(session.user, parsed.data.password);
    if (check === "too_many") return NextResponse.json({ success: false, error: "too_many" }, { status: 429 });
    if (check === "wrong") return NextResponse.json({ success: false, error: "wrong_password" }, { status: 401 });

    const token = await issueStepUpProof(createSupabaseServiceClient(), session, "password");
    return NextResponse.json(
        { success: true, data: { step_up_token: token, expires_in: STEP_UP_PROOF_SECONDS } },
        { headers: { "Cache-Control": "no-store" } },
    );
}

export const GET = withFailureReport("api/auth/step-up GET", handleGET);
export const POST = withFailureReport("api/auth/step-up POST", handlePOST);
