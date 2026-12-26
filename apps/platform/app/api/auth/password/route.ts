import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthWeakPasswordError } from "@supabase/supabase-js";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordIsWeak } from "@/lib/password-policy";
import { recordPasswordStrength } from "@/lib/password-reminder";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { provisionInvitedUserIfNeeded, recordMailboxProven } from "@/lib/team-provisioning";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite, SUPPORT_VIEWER_ACCOUNT } from "@/lib/auth/own-page-write";
import { allowPasswordWrite, reportRefusedPasswordWrite, withdrawPasswordWrite } from "@/lib/auth/password-write";
import { emailUnprovenRefusal } from "@/lib/auth/unproven-email";
import { isEmailUnproven } from "@/lib/email-unproven";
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

/** The reset or invite link this session was opened with, spent here; null when it came another way. */
async function proofByMailedLink(service: ServiceClient, session: SignedInSession): Promise<ChangeProof | null> {
    const grant = await spendEmailLinkGrant(service, session);
    return grant ? { via: grant.kind, id: grant.id } : null;
}

/**
 * Whether any other session may set the password now (lib/auth/step-up.ts): a
 * proof it was just handed, spent here, or a password sign-in moments ago.
 */
async function proofByOwner(service: ServiceClient, session: SignedInSession, token: string | undefined): Promise<ChangeProof | null> {
    if (token) {
        const spent = await spendStepUpProof(service, session, token);
        if (spent) return { via: "step_up", id: spent };
    }
    if (signedInWithPasswordJustNow(session)) return { via: "fresh_sign_in", id: null };
    return null;
}

type SessionClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * A forgot-password reset signs every other session out before the new
 * password is allowed: the auth server refuses an access token whose session
 * is gone (403 session_not_found), so a thief's copy of another session can
 * no longer ask it for a password in the moment the permission is there. The
 * auth server signs them out again with the change itself. A failure is
 * reported and the reset goes on: the database still stores the password only
 * for this session (lib/auth/password-write.ts).
 */
async function signOutOthersBeforeReset(client: SessionClient): Promise<void> {
    const { error } = await client.auth.signOut({ scope: "others" });
    if (error) {
        reportOrderError(new Error(`other sessions not signed out before a password reset: ${error.message}`), { operation: "password-reset-sessions" });
    }
}

/**
 * After a forgot-password reset the passkeys go, since a thief with a stolen
 * session may have added one (the owner adds their own again). A Google
 * sign-in linked to the account is not removed here: the page lists it so the
 * owner can remove one they did not add. Answers how many passkeys went; null
 * when they could not be removed (reported, and the page tells the owner to
 * remove them in Settings).
 */
async function removePasskeysAfterReset(service: ServiceClient, userId: string): Promise<number | null> {
    const { data, error } = await service.from("user_passkeys").delete().eq("user_id", userId).select("id");
    if (error) {
        reportOrderError(new Error(`passkeys not removed after a password reset: ${error.message}`), { operation: "password-reset-passkeys" });
        return null;
    }
    return z.array(z.object({ id: z.string() })).parse(data).length;
}

/**
 * The mailbox's owner alone knows the password now, so the team invites
 * waiting on this email can be taken (lib/team-provisioning.ts). The password
 * is already changed: a failure is reported, and the invite's own link still
 * works.
 */
async function takeWaitingInvites(service: ServiceClient, user: SignedInSession["user"], email: string, byInvite: boolean): Promise<void> {
    try {
        await recordMailboxProven(service, user.id, email);
        await provisionInvitedUserIfNeeded({
            id: user.id,
            email,
            name: null,
            emailConfirmed: Boolean(user.email_confirmed_at),
            mailbox: "new_password",
            byInvite,
        });
    } catch (error) {
        reportOrderError(error, { operation: "password-invites" });
    }
}

/**
 * The phones and browsers this account's order alerts go to are dropped with
 * the rest: whoever held the account may have added theirs, and an alert names
 * the customer. The owner's own phone links itself again the next time its
 * app is opened signed in, and a browser's bell says "off" until turned on.
 */
async function dropAlertDevicesAfterReset(service: ServiceClient, userId: string): Promise<void> {
    for (const table of ["app_devices", "chat_push_subscriptions"] as const) {
        const { error } = await service.from(table).delete().eq("user_id", userId);
        if (error) reportOrderError(new Error(`${table} not dropped after a password reset: ${error.message}`), { operation: "password-reset-devices" });
    }
}

type PasswordAnswer = Awaited<ReturnType<SessionClient["auth"]["updateUser"]>>;

/**
 * Whether the auth server surely stored no password, so the proof can be
 * used for the next try: it refused the password (a 4xx answer: weak, the
 * same, a reauthentication), or the permission was still unused when it was
 * withdrawn (the database refused or rolled the change back, or the call
 * broke before the change was made). After a 5xx or a broken call with the
 * permission spent, the change may have been stored, so the proof stays spent.
 */
function nothingStored(answer: PasswordAnswer | null, permissionUnused: boolean | null): boolean {
    if (answer && !answer.error) return false;
    const status = answer?.error?.status ?? 0;
    if (status >= 400 && status < 500) return true;
    return permissionUnused === true;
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
    const mailed = await proofByMailedLink(service, session);
    // The new password of a mailed link confirms the email too. Any other
    // change waits for the email: with a mistyped one, a forgotten new
    // password could not be reset (lib/auth/unproven-email.ts).
    if (!mailed && isEmailUnproven(user)) return emailUnprovenRefusal();
    const proof = mailed ?? (await proofByOwner(service, session, stepUpToken));
    if (!proof) return NextResponse.json({ success: false, code: STEP_UP_REQUIRED }, { status: 403 });

    const recovered = proof.via === "recovery";
    // Both links were opened in the account's mailbox; whoever else holds the
    // account (a thief, or the admin who made the login) loses it here.
    const byMailbox = recovered || proof.via === "invite";
    if (byMailbox) await signOutOthersBeforeReset(client);

    // The database stores the new password only with this server's
    // permission, for this session (lib/auth/password-write.ts), written once
    // the proof is spent.
    let writeId: string;
    try {
        writeId = await allowPasswordWrite(service, user.id, session.sessionId);
    } catch (allowError) {
        if (proof.id) await releaseStepUpProof(service, proof.id);
        throw allowError;
    }
    let answer: PasswordAnswer | null = null;
    try {
        answer = await client.auth.updateUser({ password });
    } finally {
        const unused = await withdrawPasswordWrite(service, writeId);
        if (proof.id && nothingStored(answer, unused)) await releaseStepUpProof(service, proof.id);
        const status = answer?.error?.status ?? 0;
        if (answer?.error && status >= 500) {
            reportRefusedPasswordWrite(answer.error, { via: proof.via, permission_unused: unused });
        }
    }
    const { error } = answer;
    if (error) {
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

    const passkeysRemoved = byMailbox ? await removePasskeysAfterReset(service, user.id) : 0;

    if (byMailbox) await dropAlertDevicesAfterReset(service, user.id);

    if (byMailbox && user.email) await takeWaitingInvites(service, user, user.email, proof.via === "invite");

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
