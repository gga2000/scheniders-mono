import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthWeakPasswordError } from "@supabase/supabase-js";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordIsWeak } from "@/lib/password-policy";
import { recordPasswordStrength } from "@/lib/password-reminder";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite, SUPPORT_VIEWER_ACCOUNT } from "@/lib/auth/own-page-write";
import { allowPasswordWrite, withdrawPasswordWrites } from "@/lib/auth/password-write";
import {
    readSignedInSession,
    releaseStepUpProof,
    signedInWithPasswordJustNow,
    spendEmailLinkGrant,
    spendStepUpProof,
    STEP_UP_REQUIRED,
    type SignedInSession,
} from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

const CHANGE_LIMIT = 10;
const CHANGE_WINDOW_SECONDS = 10 * 60;

const bodySchema = z.object({
    password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
    /** From /api/auth/step-up, when this session had to prove itself first. */
    step_up_token: z.string().min(1).max(200).optional(),
});

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/** Why this session may set the password: "recovery" is the forgot-password link. */
type ChangeProof = { via: "recovery" | "invite" | "step_up"; id: string } | { via: "fresh_sign_in"; id: null };

/**
 * Whether this session may set the password now (lib/auth/step-up.ts): the
 * reset or invite link it was opened with, a proof it was just handed, or a
 * password sign-in moments ago. The first two are spent here.
 */
async function proofForChange(service: ServiceClient, session: SignedInSession, token: string | undefined): Promise<ChangeProof | null> {
    const grant = await spendEmailLinkGrant(service, session);
    if (grant) return { via: grant.kind, id: grant.id };
    if (token) {
        const spent = await spendStepUpProof(service, session, token);
        if (spent) return { via: "step_up", id: spent };
    }
    if (signedInWithPasswordJustNow(session)) return { via: "fresh_sign_in", id: null };
    return null;
}

type SessionClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * After a forgot-password reset: every other session is signed out (the auth
 * server also does that on any password change) and the passkeys go, since a
 * thief with a stolen session may have added one (the owner adds their own
 * again). A Google sign-in linked to the account is not removed here: the
 * page lists it so the owner can remove one they did not add. Answers how
 * many passkeys went; null when they could not be removed (reported, and the
 * page tells the owner to remove them in Settings).
 */
async function lockOutOthers(client: SessionClient, service: ServiceClient, userId: string): Promise<number | null> {
    const { error: othersError } = await client.auth.signOut({ scope: "others" });
    if (othersError) {
        reportOrderError(new Error(`other sessions not signed out after a password reset: ${othersError.message}`), { operation: "password-reset-sessions" });
    }
    const { data, error } = await service.from("user_passkeys").delete().eq("user_id", userId).select("id");
    if (error) {
        reportOrderError(new Error(`passkeys not removed after a password reset: ${error.message}`), { operation: "password-reset-passkeys" });
        return null;
    }
    return z.array(z.object({ id: z.string() })).parse(data).length;
}

/**
 * POST /api/auth/password { password, step_up_token? }: sets a new password
 * on the signed-in account (the new-password page, after a reset link or from
 * the weak password reminder). A session that did not come from the reset
 * link proves itself first (step_up_required). Supabase holds the password
 * to its own rules; one called weak keeps a reminder a week on
 * (lib/password-reminder.ts) while a stronger one clears it. The database
 * stores no password this route did not allow (lib/auth/password-write.ts),
 * so the auth server cannot be asked around it. Supabase's "password
 * changed" security email tells the owner, once it is switched on in
 * Authentication > Emails.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
        return NextResponse.json({ success: false, code: "invalid" }, { status: 400 });
    }
    const { password, step_up_token: stepUpToken } = parsed.data;

    const client = await createSupabaseServerClient();
    const session = await readSignedInSession(client);
    if (!session) return NextResponse.json({ success: false, code: "unauthorized" }, { status: 401 });
    const { user } = session;
    if (isSupportViewer(user)) {
        return NextResponse.json({ success: false, code: "support_view", error: SUPPORT_VIEWER_ACCOUNT }, { status: 403 });
    }

    const limit = await consumeRateLimit(`password-change:${user.id}`, CHANGE_LIMIT, CHANGE_WINDOW_SECONDS);
    if (limit.error) reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "password-change-rate-limit" });
    if (!limit.allowed) {
        return NextResponse.json({ success: false, code: "too_many" }, { status: 429, headers: rateLimitHeaders(limit, CHANGE_LIMIT) });
    }

    const service = createSupabaseServiceClient();
    const proof = await proofForChange(service, session, stepUpToken);
    if (!proof) return NextResponse.json({ success: false, code: STEP_UP_REQUIRED }, { status: 403 });

    // The database stores the new password only with this server's
    // permission (lib/auth/password-write.ts), written once the proof is spent.
    try {
        await allowPasswordWrite(service, user.id);
    } catch (allowError) {
        if (proof.id) await releaseStepUpProof(service, proof.id);
        throw allowError;
    }
    const { error } = await client.auth.updateUser({ password });
    await withdrawPasswordWrites(service, user.id);
    if (error) {
        // Nothing changed, so the proof can be used for the next try.
        if (proof.id) await releaseStepUpProof(service, proof.id);
        if (isAuthWeakPasswordError(error)) {
            return NextResponse.json({ success: false, code: "weak_password", reasons: error.reasons }, { status: 422 });
        }
        if (error.code === "same_password") {
            return NextResponse.json({ success: false, code: "same_password" }, { status: 422 });
        }
        // Supabase's "Secure password change": a session older than a day
        // must prove itself again; the page sends a reset link instead.
        if (error.code === "reauthentication_needed") {
            return NextResponse.json({ success: false, code: "reauthentication_needed" }, { status: 403 });
        }
        return NextResponse.json({ success: false, code: "failed", error: error.message }, { status: 400 });
    }

    const recovered = proof.via === "recovery";
    const passkeysRemoved = recovered ? await lockOutOthers(client, service, user.id) : 0;

    // The password is changed: a reminder that could not be saved is the
    // team's to fix, never a reason to tell the owner it failed.
    try {
        await recordPasswordStrength(service, user.id, password);
    } catch (reminderError) {
        reportOrderError(reminderError, { operation: "password-reminder-record" });
    }
    return NextResponse.json(
        { success: true, data: { weak: passwordIsWeak(password), recovered, passkeys_removed: passkeysRemoved } },
        { headers: { "Cache-Control": "no-store" } },
    );
}

export const POST = withFailureReport("api/auth/password POST", handlePOST);
