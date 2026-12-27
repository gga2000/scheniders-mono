import type { User } from "@supabase/supabase-js";

/**
 * The account's address, in small letters, when a Google account that holds
 * the same, verified address signs in to it. Null for any other account.
 *
 * Read from what Google said (identity_data, which only the auth server
 * writes), never from user_metadata, which the account can change itself.
 */
export function googleEmailOf(user: Pick<User, "email" | "identities">): string | null {
    if (!user.email) return null;
    const email = user.email.toLowerCase();
    const own = (user.identities ?? []).some(({ provider, identity_data: google }) => {
        const held: unknown = google?.email;
        return provider === "google" && google?.email_verified === true && typeof held === "string" && held.toLowerCase() === email;
    });
    return own ? email : null;
}
