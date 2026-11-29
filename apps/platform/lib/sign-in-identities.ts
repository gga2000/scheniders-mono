import type { UserIdentity } from "@supabase/supabase-js";
import { z } from "zod";
import { supabase } from "@/lib/supabase";

/**
 * The ways into the signed-in account other than its email and password: a
 * Google account linked to it, a phone. After a forgot-password reset the
 * new-password page lists them (components/auth/reset-other-sign-ins.tsx),
 * because a thief who held a session may have linked one of their own.
 * Read from the auth server, never from the cached session, and removed
 * with Supabase's own unlink.
 */

export interface OtherSignIn {
    identity: UserIdentity;
    provider: string;
    /** The Google account's email or the phone number, so the owner can tell whose it is. */
    account: string | null;
    addedAt: string | null;
    /**
     * Whether the owner may remove it here: not the account's only way in
     * (Supabase keeps that one), and not one with the account's own email
     * (usesAccountEmail).
     */
    removable: boolean;
    /**
     * Its email is the account's own (letter case aside): the owner's own
     * Google account, linked by Supabase because the emails match. It stays:
     * removing it can make the auth server move the account to another
     * identity's email, which the database refuses (migration 20261129190420).
     */
    usesAccountEmail: boolean;
}

const identityData = z.object({ email: z.string().optional(), phone: z.string().optional() });

function contactOf(identity: UserIdentity): { email: string | null; phone: string | null } {
    const data = identityData.safeParse(identity.identity_data ?? {});
    if (!data.success) return { email: null, phone: null };
    return { email: data.data.email || null, phone: data.data.phone || null };
}

/** Throws when the auth server cannot say: the page then says it could not check. */
export async function loadOtherSignIns(): Promise<OtherSignIn[]> {
    // The account, with its email and identities, from the auth server itself.
    const { data, error } = await supabase.auth.getUser();
    if (error) throw new Error(`sign-in methods unavailable: ${error.message}`, { cause: error });
    const accountEmail = data.user.email?.toLowerCase() || null;
    const all = data.user.identities ?? [];
    return all
        .filter((identity) => identity.provider !== "email")
        .map((identity) => {
            const { email, phone } = contactOf(identity);
            const usesAccountEmail = email !== null && accountEmail !== null && email.toLowerCase() === accountEmail;
            return {
                identity,
                provider: identity.provider,
                account: email ?? phone,
                addedAt: identity.created_at ?? null,
                removable: all.length > 1 && !usesAccountEmail,
                usesAccountEmail,
            };
        });
}

export type SignInRemoval = { ok: true } | { ok: false; message: string };

export async function removeSignIn(identity: UserIdentity): Promise<SignInRemoval> {
    const { error } = await supabase.auth.unlinkIdentity(identity);
    return error ? { ok: false, message: error.message } : { ok: true };
}
