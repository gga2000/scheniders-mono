import { reportOrderError } from "@/lib/order-telemetry";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * Signs a new owner in on the browser that just sent the sign-up form, so
 * their shop opens without the login page. Throws when it cannot.
 *
 * The password goes through a client of its own: one that signs somebody in
 * speaks as that person from then on, and the client that makes the shop has
 * to keep its own rights.
 */
export async function signNewOwnerIn(email: string, password: string): Promise<void> {
    const { data, error } = await createSupabaseServiceClient().auth.signInWithPassword({ email, password });
    if (error) throw new Error(`New owner not signed in: ${error.message}`);

    const browser = await createSupabaseServerClient();
    // This browser may still hold another account's session (UX2-18). The new
    // one takes its place below whatever this answers; this also ends it on the server.
    const { error: oldSessionError } = await browser.auth.signOut({ scope: "local" });
    if (oldSessionError) reportOrderError(new Error(`Older session not ended: ${oldSessionError.message}`), { operation: "signup-old-session" });

    const { access_token, refresh_token } = data.session;
    const { error: sessionError } = await browser.auth.setSession({ access_token, refresh_token });
    if (sessionError) throw new Error(`New owner's session not kept: ${sessionError.message}`);
}
