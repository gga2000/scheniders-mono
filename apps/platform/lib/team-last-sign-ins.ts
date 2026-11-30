import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { reportError } from "@/lib/report-error";

// When each member last signed in (new-merchant test C9). The roster read
// user_profiles.last_login_at, which only the browser writes when it sees a
// SIGNED_IN event; a magic link, a passkey or a QR sign-in finishes on the
// server, so the owner read «أبداً» (never). team_last_sign_ins also reads
// auth.users.last_sign_in_at, which Auth stamps for every sign-in method, and
// returns the later of the two. Store admins only, like the screens.

const rowsSchema = z.array(z.object({ user_id: z.string(), last_sign_in_at: z.string().nullable() }));

/**
 * Each active member's last sign-in, by user id. If the read fails the
 * screens keep the time the profile has (what they showed before) and the
 * failure is reported, so the roster never goes blank over it.
 */
export async function loadLastSignIns(tenantId: string): Promise<Map<string, string>> {
    const { data, error } = await supabase.rpc("team_last_sign_ins", { p_tenant_id: tenantId });
    if (error) {
        reportError(error, { tags: { rpc: "team_last_sign_ins" } });
        return new Map();
    }
    const signIns = new Map<string, string>();
    for (const row of rowsSchema.parse(data ?? [])) {
        if (row.last_sign_in_at) signIns.set(row.user_id, row.last_sign_in_at);
    }
    return signIns;
}

/** The later of two sign-in times; either may be missing. */
export function laterSignIn(a: string | null | undefined, b: string | null | undefined): string | null {
    if (!a) return b ?? null;
    if (!b) return a;
    return new Date(b).getTime() > new Date(a).getTime() ? b : a;
}
