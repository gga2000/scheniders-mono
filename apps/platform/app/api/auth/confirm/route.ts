import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { env } from '@/lib/env';
import { inviteLinkIsFresh, provisionInvitedUserIfNeeded } from '@/lib/team-provisioning';
import { supabaseServerFetch } from '@scheniders/shared/supabase-fetch';
import { safeRedirectPath } from '@scheniders/shared/safe-redirect-path';
import { withFailureReport } from "@/lib/job-monitor";
import { recordEmailLinkGrant, sessionClaims } from '@/lib/auth/step-up';
import { createSupabaseServiceClient } from '@/lib/supabase-server';
import { reportOrderError } from '@/lib/order-telemetry';
import { DASHBOARD_HOSTS, dashboardRedirectUrl } from '@/lib/dashboard-host';

/**
 * Email link handler (password reset, sign-up confirm, email change).
 *
 * The Supabase email templates point their button here, on our own domain,
 * instead of at `<project>.supabase.co/auth/v1/verify`. A sender of
 * scheniders.com whose button opens a foreign supabase.co host is what made
 * Gmail flag the reset email as phishing. Using `token_hash` + verifyOtp also
 * works when the link is opened on a different device or browser than the one
 * that asked for it (the PKCE `code` flow does not).
 *
 * Template link: /api/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password
 */
const otpTypeSchema = z.enum(['recovery', 'signup', 'email', 'email_change', 'invite', 'magiclink']);

/**
 * The links that carry a team invite (lib/team-invite-email.ts). A sign-up or
 * email-change link can be asked for by someone who chose the password; a
 * reset link takes the invite once the new password is set.
 */
const INVITE_LINKS: ReadonlySet<z.infer<typeof otpTypeSchema>> = new Set(['invite', 'magiclink', 'email']);

type LinkClient = ReturnType<typeof createServerClient>;
type OpenedSession = { access_token: string } | null;

/**
 * Records that this reset or invite link opened `session`, so the
 * new-password page may set a password without the old one
 * (lib/auth/step-up.ts). False when it could not: that is reported, and the
 * session the link opened is ended, since without its grant it could only
 * reach a page asking for the password the owner has lost.
 */
async function linkGrantRecorded(supabase: LinkClient, session: OpenedSession, userId: string, kind: 'recovery' | 'invite'): Promise<boolean> {
    try {
        const claims = session ? sessionClaims(session.access_token) : null;
        if (!claims) throw new Error(`${kind} link opened no session`);
        await recordEmailLinkGrant(createSupabaseServiceClient(), { userId, sessionId: claims.session_id }, kind);
        return true;
    } catch (error) {
        reportOrderError(error, { operation: 'email-link-grant' });
        const { error: endError } = await supabase.auth.signOut({ scope: 'local' });
        if (endError) reportOrderError(new Error(`link session not ended: ${endError.message}`), { operation: 'email-link-grant-signout' });
        return false;
    }
}

async function handleGET(request: NextRequest) {
    // A link to an old dashboard address (the staff console's support view
    // and demo store, an email sent before the move) opens on the new one
    // first: the session it opens is a cookie of the address that verifies
    // it, and every page it then goes to lives on the new address.
    const moved = dashboardRedirectUrl(DASHBOARD_HOSTS, {
        host: request.headers.get('host') ?? request.nextUrl.host,
        method: request.method,
        pathname: request.nextUrl.pathname,
        search: request.nextUrl.search,
    });
    if (moved) return NextResponse.redirect(moved, 308);

    const { searchParams, origin } = new URL(request.url);
    const tokenHash = searchParams.get('token_hash');
    const type = otpTypeSchema.safeParse(searchParams.get('type'));
    const next = safeRedirectPath(searchParams.get('next'));

    if (tokenHash && type.success) {
        const response = NextResponse.redirect(`${origin}${next}`);

        const supabase = createServerClient(
            env.NEXT_PUBLIC_SUPABASE_URL,
            env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
            {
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
            }
        );

        // Asked first: opening an invite stores a password on the account.
        const freshInvite = type.data === 'invite' && (await inviteLinkIsFresh(createSupabaseServiceClient(), tokenHash));
        const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type.data });

        if (!error) {
            const u = data.user;
            if (u) {
                const meta = u.user_metadata as { full_name?: string; name?: string } | undefined;
                const { reason } = await provisionInvitedUserIfNeeded({
                    id: u.id,
                    email: u.email,
                    name: meta?.full_name ?? meta?.name ?? null,
                    emailConfirmed: Boolean(u.email_confirmed_at),
                    byInvite: INVITE_LINKS.has(type.data),
                    mailbox: freshInvite ? 'new_password' : INVITE_LINKS.has(type.data) ? 'opened' : 'none',
                });
                // A reset or invite link opens the new-password page, which may
                // then set a password without the old one (lib/auth/step-up.ts).
                // Recorded here, against the session the link just opened:
                // nothing in that session's token tells it apart from a
                // computer or passkey sign-in (all say amr "otp").
                // A grant that could not be saved sends the owner to ask for a
                // fresh link, instead of an error page.
                if ((type.data === 'recovery' || type.data === 'invite') && !(await linkGrantRecorded(supabase, data.session, u.id, type.data))) {
                    return NextResponse.redirect(`${origin}/forgot-password?link=expired`);
                }
                // A sign-in link that carries a team invite, on an account whose
                // password someone else may know: a new password first, which
                // then takes the invite.
                if (reason === 'needs-password' && type.data !== 'invite') {
                    if (!(await linkGrantRecorded(supabase, data.session, u.id, 'invite'))) {
                        return NextResponse.redirect(`${origin}/forgot-password?link=expired`);
                    }
                    response.headers.set('location', `${origin}/reset-password`);
                }
            }
            return response;
        }
    }

    // Expired, already used or malformed link: a reset link sends the user back
    // to ask for a fresh one. Anything else goes to login, which says the link
    // no longer works: a sign-up link opened on the phone and then again on a
    // computer lands here the second time, and must not drop the owner quietly
    // into whatever other account that browser is still signed in to.
    const fallback = type.success && type.data === 'recovery' ? '/forgot-password?link=expired' : '/login?link=used';
    return NextResponse.redirect(`${origin}${fallback}`);
}

export const GET = withFailureReport("api/auth/confirm GET", handleGET);
