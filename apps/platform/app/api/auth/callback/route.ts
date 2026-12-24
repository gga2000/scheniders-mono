import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { z } from 'zod';
import { env } from '@/lib/env';
import { supabaseServerFetch } from '@scheniders/shared/supabase-fetch';
import { provisionInvitedUserIfNeeded } from '@/lib/team-provisioning';
import { safeRedirectPath } from '@scheniders/shared/safe-redirect-path';
import { withFailureReport } from "@/lib/job-monitor";
import { sessionClaims, type SessionClaims } from '@/lib/auth/step-up';
import { reportError } from "@/lib/report-error";
import { GOOGLE_LINK_FAILED_PARAM, GOOGLE_LINK_RETURN_PARAM } from "@/lib/auth/google-link-return";

const googleIdentitySchema = z.object({ email: z.string(), email_verified: z.literal(true) });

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

/** The auth server client for this callback, writing its cookies onto `response`. */
function callbackClient(request: NextRequest, response: NextResponse) {
    return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        global: { fetch: supabaseServerFetch() },
        cookies: {
            getAll() {
                return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value, options }) => {
                    response.cookies.set(name, value, options);
                });
            },
        },
    });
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
    const { data } = await callbackClient(request, response).auth.getUser();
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

/**
 * Whether this session came in through a Google account that holds the same,
 * verified address as the account: as good as a link opened in that mailbox.
 */
function cameWithOwnGoogle(user: User, claims: SessionClaims | null): boolean {
    if (!user.email || !claims?.amr?.some((step) => step.method === 'oauth')) return false;
    const email = user.email.toLowerCase();
    return (user.identities ?? []).some((identity) => {
        const google = googleIdentitySchema.safeParse(identity.identity_data);
        return identity.provider === 'google' && google.success && google.data.email.toLowerCase() === email;
    });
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
 */
async function handleGET(request: NextRequest) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get('code');
    const next = safeRedirectPath(searchParams.get('next'));
    const googleLinkReturn = searchParams.get(GOOGLE_LINK_RETURN_PARAM) === 'google';

    if (googleLinkReturn && (searchParams.has('error') || searchParams.has('error_description') || !code)) {
        return refusedGoogleLink(request, searchParams, 'auth_server_error');
    }

    if (code) {
        const response = NextResponse.redirect(`${origin}${next}`);
        const supabase = callbackClient(request, response);

        const { data, error } = await supabase.auth.exchangeCodeForSession(code);

        if (!error) {
            // Auto-provision an invited user (e.g. first Google sign-in whose email
            // is on the team_invites allowlist). Someone who already has a shop
            // joins another through the invite's own link instead. Best-effort — never blocks the redirect.
            const u = data?.user;
            if (u) {
                const meta = u.user_metadata as { full_name?: string; name?: string } | undefined;
                const claims = data.session ? sessionClaims(data.session.access_token) : null;
                await provisionInvitedUserIfNeeded({
                    id: u.id,
                    email: u.email,
                    name: meta?.full_name ?? meta?.name ?? null,
                    emailConfirmed: Boolean(u.email_confirmed_at),
                    byInvite: false,
                    mailbox: cameWithOwnGoogle(u, claims) ? 'opened' : 'none',
                });
            }
            return response;
        }
        if (googleLinkReturn) return refusedGoogleLink(request, searchParams, 'exchange_failed', response);
    }

    // If there's an error or no code, redirect to login
    return NextResponse.redirect(`${origin}/login`);
}

export const GET = withFailureReport("api/auth/callback GET", handleGET);
