import { after, NextRequest, NextResponse } from 'next/server';
import { isAuthWeakPasswordError, type AuthError } from '@supabase/supabase-js';
import { z } from 'zod';
import { createDeadline } from '@scheniders/shared/supabase-fetch';
import { signNewOwnerIn } from '@/lib/auth/first-sign-in';
import { refuseCrossSiteWrite } from '@/lib/auth/own-page-write';
import { mailSignupLink, openUnprovenAccount } from '@/lib/auth/unproven-email';
import { confirmMailReturn } from '@/lib/first-page';
import { withFailureReport } from "@/lib/job-monitor";
import { TERMS_VERSION } from '@/lib/legal-contact';
import { reportOrderError } from '@/lib/order-telemetry';
import { invalidSignup, shopMade, shopNotMade } from '@/lib/signup-answers';
import { admitSignup, refuseSignupFlood, shopFields } from '@/lib/signup-gate';
import { createShop, furnishShop, type ShopOwner } from '@/lib/signup-shop';
import { newSignupWaitTicket } from '@/lib/signup-wait';
import { sendWelcomeLater } from '@/lib/signup-welcome';
import { createSupabaseServiceClient } from '@/lib/supabase-server';

const signupSchema = z.object({
    email: z.string().trim().toLowerCase().pipe(z.email()),
    password: z.string().min(8, 'Password must be at least 8 characters').max(72),
    ...shopFields,
});

/** The longest a new owner waits for the mail server. The shop then opens without it, and the mail follows. */
const MAIL_LIMIT_MS = 5_000;

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/** Why Supabase made no account. */
function accountRefused(error: AuthError): NextResponse {
    if (
        error.code === 'email_exists' ||
        error.code === 'user_already_exists' ||
        error.message.includes('already registered') ||
        error.message.includes('already exists')
    ) {
        return NextResponse.json({ error: 'An account with this email already exists', code: 'email_taken' }, { status: 409 });
    }
    // Supabase's password rules (length, letters and digits) and its
    // leaked-password check: the form shows the reason under the field.
    if (isAuthWeakPasswordError(error)) {
        return NextResponse.json({ error: error.message, code: 'weak_password', reasons: error.reasons }, { status: 422 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
}

/**
 * Lets the new owner straight into their shop, before the email is confirmed
 * (lib/auth/unproven-email.ts). False when the door did not open: reported,
 * and the page then waits for the mailed link, as it did before.
 *
 * `mail` goes first. The auth server mails a confirm link only to an account
 * that is not open yet, and opening it is what moves that link out of the
 * auth server's hands.
 */
async function letOwnerIn(db: ServiceClient, owner: ShopOwner, password: string, mail: Promise<boolean>): Promise<boolean> {
    try {
        const mailed = await createDeadline(MAIL_LIMIT_MS)(mail.then(() => true)).catch(() => false);
        if (!(await openUnprovenAccount(db, owner.userId))) throw new Error('The new account was not one to open');
        if (!mailed) {
            // A link mailed after the door opened is moved the same way.
            after(async () => {
                await mail;
                await openUnprovenAccount(db, owner.userId);
            });
        }
        await signNewOwnerIn(owner.email, password);
        return true;
    } catch (cause) {
        reportOrderError(cause, { operation: 'signup-open-shop' });
        return false;
    }
}

// =============================================
// POST /api/auth/signup
// Creates a new tenant + user account, and signs its owner in
// =============================================

async function handlePOST(request: NextRequest) {
    // It signs this browser in: a store's page must not be able to do that to its visitors.
    const refused = refuseCrossSiteWrite(request);
    if (refused) return refused;

    try {
        const flooded = await refuseSignupFlood(request);
        if (flooded) return flooded;

        const parsed = signupSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return invalidSignup(parsed.error);
        const { email, password, business_types: businessTypes, terms_version: termsVersion } = parsed.data;

        const adminClient = createSupabaseServiceClient();
        const admitted = await admitSignup(request, adminClient, parsed.data);
        if (admitted.refused) return admitted.refused;

        // ── 1. Create Supabase auth user ──
        // Unconfirmed, so that Supabase mails its confirm link; the account is
        // opened right after, with a mark that says nobody has proven the
        // address (letOwnerIn). When that fails, the page waits for the link,
        // often opened on the owner's phone: the ticket lets the page left
        // open on the computer notice and carry on (/api/auth/signup/wait).
        const waitTicket = newSignupWaitTicket();
        const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
            email,
            password,
            email_confirm: false,
            app_metadata: {
                signup_wait: waitTicket.hash,
                // Only the server writes app_metadata, so an owner cannot change what they agreed to.
                ...(termsVersion === TERMS_VERSION && { terms: { version: TERMS_VERSION, accepted_at: new Date().toISOString() } }),
            },
        });
        if (authError) {
            await admitted.giveBackProof();
            return accountRefused(authError);
        }
        const owner: ShopOwner = { userId: authData.user.id, email };

        // ── 2. The shop and its owner's profile, or nothing ──
        const creation = await createShop(adminClient, owner, admitted.details);
        if (!creation.ok) {
            await adminClient.auth.admin.deleteUser(owner.userId);
            await admitted.giveBackProof();
            return shopNotMade(creation);
        }
        const { shop } = creation;

        // ── 3. The confirm mail, while the rest of the shop is written ──
        const mail = mailSignupLink(adminClient, email, confirmMailReturn(request.nextUrl.origin));
        const setup = await furnishShop(adminClient, owner, shop, { businessTypes, password });
        sendWelcomeLater(request, adminClient, admitted, shop);

        // ── 4. Into the shop ──
        const signedIn = await letOwnerIn(adminClient, owner, password, mail);
        return shopMade(owner.userId, shop, setup, {
            signed_in: signedIn,
            wait_ticket: waitTicket.ticket,
            // The page that has to wait for the link mails it itself when none went out from here.
            ...(!signedIn && { mail_sent: await mail }),
        });
    } catch (err) {
        console.error('[Signup] Unexpected error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export const POST = withFailureReport("api/auth/signup POST", handlePOST);
