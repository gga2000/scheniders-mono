import { z } from "zod";
import { reportOrderError } from "@/lib/order-telemetry";
import { reportError } from "@/lib/report-error";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * The database stores a new password for an account only when this server
 * allowed it moments ago, for the session that asked (migration
 * 20261129190410: a trigger on auth.users refuses a change for an account
 * with no live auth_password_writes row, and at COMMIT spends the row whose
 * session is still signed in, or rolls the change back). So a thief holding a session's access
 * token cannot set a password by calling the auth server directly, around
 * /api/auth/password, and cannot take the owner's permission in the moment
 * before the owner's change: the thief's change signs the owner's session
 * out, so it rolls back.
 *
 * Call allowPasswordWrite only once the change itself is allowed (the
 * step-up proof or the reset link's grant is spent), right before asking the
 * auth server for it, and withdrawPasswordWrite as soon as it answers, or
 * fails to: a change it refused before storing (a weak or same password)
 * leaves its row, which must not wait out its 60 seconds.
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

const writeRows = z.array(z.object({ id: z.string() }));

/**
 * Writes the permission for one change of this account's password, from
 * `sessionId` (the session this server verified), after clearing the
 * account's expired ones. Answers the row's id, for withdrawPasswordWrite.
 */
export async function allowPasswordWrite(service: ServiceClient, userId: string, sessionId: string): Promise<string> {
    const { error: sweepError } = await service.from("auth_password_writes").delete().eq("user_id", userId).lt("expires_at", new Date().toISOString());
    if (sweepError) throw new Error(`expired password writes not cleared: ${sweepError.message}`);
    const { data, error } = await service.from("auth_password_writes").insert({ user_id: userId, session_id: sessionId }).select("id");
    if (error) throw new Error(`password write not allowed: ${error.message}`);
    const [row] = writeRows.parse(data);
    if (!row) throw new Error("password write not allowed: no row came back");
    return row.id;
}

/**
 * Removes the permission once the auth server has answered. Answers true
 * when it was still there (so no password was stored with it), false when
 * the change spent it, and null when that is unknown (the delete failed,
 * reported; the row runs out within 60 seconds).
 */
export async function withdrawPasswordWrite(service: ServiceClient, writeId: string): Promise<boolean | null> {
    const { data, error } = await service.from("auth_password_writes").delete().eq("id", writeId).select("id");
    if (error) {
        reportOrderError(new Error(`password write not withdrawn: ${error.message}`), { operation: "password-write-withdraw" });
        return null;
    }
    return writeRows.parse(data).length > 0;
}

/**
 * The auth server failed to store a password this server allowed (its 5xx
 * answer, which is what the database's refusal becomes: 42501 "not allowed
 * by the app" or "ended before it was stored"). Reported under its own tag,
 * so a refusal that should not happen (the guard migration's emergency note)
 * is seen at once.
 */
export function reportRefusedPasswordWrite(error: { message: string; status?: number; code?: string }, extra: Record<string, unknown>): void {
    reportError(new Error(`password not stored by the auth server: ${error.message}`), {
        tags: { area: "auth", operation: "password-write-refused" },
        contexts: { password_write: { status: error.status ?? null, code: error.code ?? null, ...extra } },
    });
}
