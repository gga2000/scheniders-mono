import { NextResponse, type NextRequest } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { provisionInvitedUserIfNeeded, recordMailboxProven } from '@/lib/team-provisioning';
import { safeRedirectPath } from '@scheniders/shared/safe-redirect-path';
import { withFailureReport } from "@/lib/job-monitor";
import { isEmailUnproven } from '@/lib/email-unproven';
import { FIRST_PAGE } from '@/lib/first-page';
import { SIGNUP_GOOGLE_FAILED, SIGNUP_PAGE } from '@/lib/signup-paths';
import { hasProfile } from '@/lib/auth/has-profile';
import { googleEmailOf } from '@/lib/auth/own-google';
import { redirectClient } from '@/lib/auth/redirect-client';
import { sessionClaims, type SessionClaims } from '@/lib/auth/step-up';
import { claimUnprovenAccount } from '@/lib/auth/unproven-email';
import { createSupabaseServiceClient } from '@/lib/supabase-server';
import { reportError } from "@/lib/report-error";
import { GOOGLE_LINK_FAILED_PARAM, GOOGLE_LINK_RETURN_PARAM } from "@/lib/auth/google-link-return";

/** An OAuth error word or error code: anything else in the query is not one. */
const ERROR_WORD = /^[a-z0-9_]{1,64}$/;

/**
 * The auth server's error description, safe to report: an email address or a
 * token-like run cannot be in it (the query is the browser's, so it can
 * carry anything), and it is cut short.
 */
function reportableDescription(description: string | null): string | null {
    if (!description) return null;
    return description
        .replace(/[^\s@]+@[^\s@]+/g, "[email]")
        .replace(/[A-Za-z0-9._~+/=-]{24,}/g, "[redacted]")
        .slice(0, 200);
}

/**
 * A Google link that came back without a session for it: the auth server
 * answered with an error (the database's refusal of an identity with another
 * email, migration 20261129224828, comes back as server_error "Error creating
 * identity"), or its code could not be exchanged. The owner goes back to
 * Settings, which says the link did not go through. Anyone can open this
 * address with an error in it, so it is reported only for a signed-in
 * account, under its own tag and with no email or token in it. `carried`:
 * cookies the exchange already set.
 */
async function refusedGoogleLink(
    request: NextRequest,
    searchParams: URLSearchParams,
    reason: "auth_server_error" | "exchange_failed",
    carried?: NextResponse,
): Promise<NextResponse> {
    const response = NextResponse.redirect(`${new URL(request.url).origin}/settings?${GOOGLE_LINK_FAILED_PARAM}=failed`);
    carried?.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
    const { data } = await redirectClient(request, response).auth.getUser();
    if (!data.user) return response;

    const error = searchParams.get("error");
    const errorCode = searchParams.get("error_code");
    const word = (value: string | null) => (value && ERROR_WORD.test(value) ? value : null);
    reportError(new Error("Google link refused by the auth server"), {
        tags: { area: "auth", operation: "identity-link-refused", reason, error: word(error) ?? "none" },
        contexts: {
            identity_link: {
                reason,
                error: word(error),
                error_code: word(errorCode),
                description: reportableDescription(searchParams.get("error_description")),
            },
        },
    });
    return response;
}

/** A session that came in through the Google account holding the account's own address. */
type OwnGoogle = { email: string; sessionId: string };

/**
 * The session, when it came in through a Google account that holds the same,
 * verified address as the account: as good as a link opened in that mailbox.
 * Null for any other.
 */
function ownGoogleSession(user: User, claims: SessionClaims | null): OwnGoogle | null {
    if (!claims?.amr?.some((step) => step.method === 'oauth')) return null;
    const email = googleEmailOf(user);
    return email === null ? null : { email, sessionId: claims.session_id };
}

/**
 * The address's own Google account came in to a shop nobody had confirmed the
 * email of (lib/auth/unproven-email.ts), which confirms it. Whoever signed up
 * may be somebody else, though, and still know the password: unless this
 * browser was signed in to the shop already, every other way in goes.
 */
async function confirmByGoogle(request: NextRequest, userId: string, google: OwnGoogle): Promise<void> {
    const db = createSupabaseServiceClient();
    const { data } = await redirectClient(request, NextResponse.next()).auth.getUser();
    if (data.user?.id === userId) await recordMailboxProven(db, userId, google.email);
    else await claimUnprovenAccount(db, userId, google.sessionId);
}

/**
 * Where somebody who pressed Google on the sign-up page goes on. One with a
 * shop already, their own or as a team member, goes into it.
 */
async function afterGoogleAtSignup(userId: string, signupPage: string): Promise<string> {
    try {
        return (await hasProfile(createSupabaseServiceClient(), userId)) ? FIRST_PAGE : signupPage;
    } catch (cause) {
        // The route that makes the shop asks again (/api/auth/signup/google).
        reportError(cause, { tags: { area: "auth", operation: "google-signup-profile" } });
        return signupPage;
    }
}

/**
 * Back on the sign-up page with nobody signed in. Whoever turned back at
 * Google knows why, so the page says nothing; the auth server's own refusals
 * carry an error code, and theirs does not.
 */
function signupAgain(searchParams: URLSearchParams): string {
    const turnedBack = searchParams.get('error') === 'access_denied' && !searchParams.has('error_code');
    return turnedBack ? SIGNUP_PAGE : SIGNUP_GOOGLE_FAILED;
}

/**
 * Auth Callback Handler
 * 
 * Handles Supabase auth callbacks for:
 * - Email verification
 * - Password reset links
 * - OAuth redirects
 * - The return from linking Google (lib/link-google-client.ts marks it): one
 *   that failed goes back to Settings, reported; any other failure goes to
 *   the sign-in page, as before.
 * - The return from Google to the sign-up page, where the shop is made
 *   (/api/auth/signup/google); a failed one goes back there too.
 */
async function handleGET(request: NextRequest) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get('code');
    const next = safeRedirectPath(searchParams.get('next'));
    const googleLinkReturn = searchParams.get(GOOGLE_LINK_RETURN_PARAM) === 'google';
    const signingUp = new URL(next, origin).pathname === SIGNUP_PAGE;

    if (googleLinkReturn && (searchParams.has('error') || searchParams.has('error_description') || !code)) {
        return refusedGoogleLink(request, searchParams, 'auth_server_error');
    }

    if (code) {
        const response = NextResponse.redirect(`${origin}${next}`);
        const supabase = redirectClient(request, response);

        const { data, error } = await supabase.auth.exchangeCodeForSession(code);

        if (!error) {
            const u = data?.user;
            if (u) {
                const meta = u.user_metadata as { full_name?: string; name?: string } | undefined;
                const claims = data.session ? sessionClaims(data.session.access_token) : null;
                const google = ownGoogleSession(u, claims);
                if (google && isEmailUnproven(u)) {
                    try {
                        await confirmByGoogle(request, u.id, google);
                    } catch (cause) {
                        // Nobody goes into a shop whose password a stranger may still hold.
                        reportError(cause, { tags: { area: "auth", operation: "google-confirms-email" } });
                        await supabase.auth.signOut({ scope: 'local' });
                        return NextResponse.redirect(`${origin}/login`);
                    }
                    // The session's own copy of the account still says "not confirmed" until it is renewed.
                    const { error: renewError } = await supabase.auth.refreshSession();
                    if (renewError) reportError(renewError, { tags: { area: "auth", operation: "google-confirms-email-session" } });
                }
                // A shop of their own is what they pressed for: no invite is taken, and no staff member has to look.
                if (signingUp) {
                    response.headers.set('location', `${origin}${await afterGoogleAtSignup(u.id, next)}`);
                    return response;
                }
                // Auto-provision an invited user (e.g. first Google sign-in whose email
                // is on the team_invites allowlist). Someone who already has a shop
                // joins another through the invite's own link instead. Best-effort — never blocks the redirect.
                await provisionInvitedUserIfNeeded({
                    id: u.id,
                    email: u.email,
                    name: meta?.full_name ?? meta?.name ?? null,
                    emailConfirmed: Boolean(u.email_confirmed_at),
                    byInvite: false,
                    mailbox: google ? 'opened' : 'none',
                });
            }
            return response;
        }
        if (googleLinkReturn) return refusedGoogleLink(request, searchParams, 'exchange_failed', response);
    }

    // An error, no code, or one that opened nothing.
    return NextResponse.redirect(`${origin}${signingUp ? signupAgain(searchParams) : '/login'}`);
}

export const GET = withFailureReport("api/auth/callback GET", handleGET);
