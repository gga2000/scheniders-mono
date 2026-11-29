import * as Sentry from "@sentry/nextjs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

/**
 * The database stores a new password for an existing account only when the
 * server allowed it moments ago (migration 20261129190410: at COMMIT a
 * trigger on auth.users spends the auth_password_writes row of the request
 * that made the change). Write one right before asking the auth server to
 * set a password, and withdraw it as soon as it answers, or fails to.
 *
 * The staff reset's row names no session. It is this admin call's because
 * the call carries the row's id in app_metadata (passwordWriteMetadata),
 * which the auth server writes in the same transaction as the password and
 * which nobody but an admin can set; the admin API also ends every session,
 * which the database checks. So a thief changing the password from a stolen
 * session cannot spend it, even by signing their own session out meanwhile.
 * clearPasswordWriteKey takes the key off again afterwards (a leftover one
 * names a spent row and allows nothing). The platform's
 * lib/auth/password-write.ts is the same contract.
 */

/** The app_metadata key that names the staff reset's permission row. */
export const PASSWORD_WRITE_KEY = "fermi_password_write";

/** The app_metadata the admin password call sends with permission row `writeId`. */
export function passwordWriteMetadata(writeId: string): Record<string, string> {
  return { [PASSWORD_WRITE_KEY]: writeId };
}

const writeRows = z.array(z.object({ id: z.string() }));

export type PasswordWritePermission = { id: string; error: null } | { id: null; error: string };

export async function allowPasswordWrite(supabase: SupabaseClient, userId: string): Promise<PasswordWritePermission> {
  const { error: sweepError } = await supabase
    .from("auth_password_writes")
    .delete()
    .eq("user_id", userId)
    .lt("expires_at", new Date().toISOString());
  if (sweepError) return { id: null, error: sweepError.message };
  const { data, error } = await supabase.from("auth_password_writes").insert({ user_id: userId, session_id: null }).select("id");
  if (error) return { id: null, error: error.message };
  const [row] = writeRows.parse(data);
  return row ? { id: row.id, error: null } : { id: null, error: "no permission row came back" };
}

/** Removes the permission once the auth server has answered; a failure is reported (the row runs out within 60 seconds). */
export async function withdrawPasswordWrite(supabase: SupabaseClient, writeId: string): Promise<void> {
  const { error } = await supabase.from("auth_password_writes").delete().eq("id", writeId);
  if (error) {
    Sentry.captureException(new Error(`password write not withdrawn: ${error.message}`), {
      tags: { area: "auth", operation: "password-write-withdraw" },
    });
  }
}

/**
 * The auth server failed to store a password this server allowed (its 5xx
 * answer, which is what the database's refusal becomes: 42501 "not allowed
 * by the app" or "must end every session"). Reported under its own tag, so a
 * refusal that should not happen (the guard migration's emergency note) is
 * seen at once.
 */
export function reportRefusedPasswordWrite(error: { message: string; status?: number; code?: string }): void {
  Sentry.captureException(new Error(`password not stored by the auth server: ${error.message}`), {
    tags: { area: "auth", operation: "password-write-refused", writer: "staff-password-reset" },
    contexts: { password_write: { status: error.status ?? null, code: error.code ?? null } },
  });
}

/**
 * Takes the permission's key off the account's app_metadata once the reset
 * is stored (the auth server merges app_metadata: null removes only that
 * key). A failure is reported and nothing else: the key names a spent row.
 */
export async function clearPasswordWriteKey(supabase: SupabaseClient, userId: string): Promise<void> {
  const { error } = await supabase.auth.admin.updateUserById(userId, { app_metadata: { [PASSWORD_WRITE_KEY]: null } });
  if (error) {
    Sentry.captureException(new Error(`password write key not cleared: ${error.message}`), {
      tags: { area: "auth", operation: "password-write-key-clear" },
    });
  }
}
