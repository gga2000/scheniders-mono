import * as Sentry from "@sentry/nextjs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

/**
 * The database stores a new password for an existing account only when the
 * server allowed it moments ago (migration 20261129190410: a trigger on
 * auth.users spends one auth_password_writes row per change). Write one right
 * before asking the auth server to set a password, and withdraw it as soon as
 * it answers, or fails to. The staff reset's row names no session: at COMMIT
 * the database then needs every session of the account gone, which the admin
 * API's password change does in the same transaction (a thief's change from
 * a stolen session keeps the thief's own, so it rolls back). The platform's
 * lib/auth/password-write.ts is the same contract.
 */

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
