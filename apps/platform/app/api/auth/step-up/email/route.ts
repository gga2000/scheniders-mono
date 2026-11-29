import { NextResponse, type NextRequest } from "next/server";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite } from "@/lib/auth/own-page-write";
import { readSignedInSession } from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

// Each one is an email from Supabase's shared budget.
const USER_LIMIT = 3;
const WINDOW_SECONDS = 60 * 60;

/**
 * POST /api/auth/step-up/email: for an account with neither a password it
 * remembers nor a passkey (a Google-only account, or a forgotten password),
 * the proof is its inbox. Sends Supabase's password-reset email to the
 * signed-in account's own address; its link opens the new-password page on
 * a session that may set a password without the old one
 * (/api/auth/confirm records it). Sent with the service role: the person is
 * signed in and the address is their own, so no captcha is asked.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const session = await readSignedInSession(await createSupabaseServerClient());
    if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    if (isSupportViewer(session.user)) return NextResponse.json({ success: false, error: "support_view" }, { status: 403 });
    const email = session.user.email;
    if (!email) return NextResponse.json({ success: false, error: "no_email" }, { status: 409 });

    const limit = await consumeRateLimit(`step-up-email:${session.user.id}`, USER_LIMIT, WINDOW_SECONDS);
    if (limit.error) reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "step-up-email-rate-limit" });
    if (!limit.allowed) {
        return NextResponse.json({ success: false, error: "too_many" }, { status: 429, headers: rateLimitHeaders(limit, USER_LIMIT) });
    }

    const { origin } = new URL(request.url);
    const { error } = await createSupabaseServiceClient().auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset-password` });
    if (error) {
        if (error.status === 429) return NextResponse.json({ success: false, error: "too_many" }, { status: 429 });
        throw new Error(`step-up email not sent: ${error.message}`);
    }
    return NextResponse.json({ success: true, data: { email } }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withFailureReport("api/auth/step-up/email POST", handlePOST);
