import type { AuthError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

/**
 * The first page a new owner sees, the same one the confirm email opens
 * (packages/supabase/templates/confirm-signup.html). The welcome to the setup
 * guide pops up there; it never shows on the store wizard (/store/onboarding),
 * where /store sends a brand-new shop (Ali, 3 Dec).
 */
export const FIRST_PAGE = "/orders";

/**
 * Asks Supabase to mail the sign-up confirm link again: the sign-up page and
 * the login page both send it here. Supabase holds the limits (per address and
 * per visitor) and checks the CAPTCHA token.
 */
export async function sendSignupConfirmMail(email: string, captchaToken: string | undefined): Promise<AuthError | null> {
    const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { captchaToken, emailRedirectTo: `${window.location.origin}/api/auth/callback?next=${FIRST_PAGE}` },
    });
    return error;
}
