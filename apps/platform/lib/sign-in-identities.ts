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
    /** Supabase keeps an account's last way in: one that is the only identity cannot be removed. */
    removable: boolean;
}

const identityData = z.object({ email: z.string().optional(), phone: z.string().optional() });

function accountOf(identity: UserIdentity): string | null {
    const data = identityData.safeParse(identity.identity_data ?? {});
    if (!data.success) return null;
    return data.data.email ?? data.data.phone ?? null;
}

/** Throws when the auth server cannot say: the page then says it could not check. */
export async function loadOtherSignIns(): Promise<OtherSignIn[]> {
    const { data, error } = await supabase.auth.getUserIdentities();
    if (error) throw new Error(`sign-in methods unavailable: ${error.message}`, { cause: error });
    const all = data.identities;
    return all
        .filter((identity) => identity.provider !== "email")
        .map((identity) => ({
            identity,
            provider: identity.provider,
            account: accountOf(identity),
            addedAt: identity.created_at ?? null,
            removable: all.length > 1,
        }));
}

export type SignInRemoval = { ok: true } | { ok: false; message: string };

export async function removeSignIn(identity: UserIdentity): Promise<SignInRemoval> {
    const { error } = await supabase.auth.unlinkIdentity(identity);
    return error ? { ok: false, message: error.message } : { ok: true };
}
