import type { AuthError } from "@supabase/supabase-js";
import { confirmMailReturn } from "@/lib/first-page";
import { supabase } from "@/lib/supabase";

/**
 * Asks Supabase to mail the sign-up confirm link again: the sign-up page and
 * the login page both send it here. Supabase holds the limits (per address and
 * per visitor) and checks the CAPTCHA token.
 */
export async function sendSignupConfirmMail(email: string, captchaToken: string | undefined): Promise<AuthError | null> {
    const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { captchaToken, emailRedirectTo: confirmMailReturn(window.location.origin) },
    });
    return error;
}
