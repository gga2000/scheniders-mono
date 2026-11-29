import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The database stores a new password for an existing account only when the
 * server allowed it moments ago (migration 20261129190410: a trigger on
 * auth.users spends one auth_password_writes row per change). Write one right
 * before asking the auth server to set a password, and withdraw what the
 * change did not use as soon as it answers. The platform's
 * lib/auth/password-write.ts is the same contract.
 */
export async function allowPasswordWrite(supabase: SupabaseClient, userId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from("auth_password_writes").insert({ user_id: userId });
  return { error: error ? error.message : null };
}

export async function withdrawPasswordWrites(supabase: SupabaseClient, userId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from("auth_password_writes").delete().eq("user_id", userId);
  return { error: error ? error.message : null };
}
