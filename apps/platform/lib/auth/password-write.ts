import { reportOrderError } from "@/lib/order-telemetry";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * The database stores a new password for an account only when this server
 * allowed it moments ago (migration 20261129190410: a trigger on auth.users
 * spends one auth_password_writes row per change, and refuses a change
 * without one). So a thief holding a session's access token cannot set a
 * password by calling the auth server directly, around /api/auth/password.
 *
 * Call allowPasswordWrite only once the change itself is allowed (the
 * step-up proof or the reset link's grant is spent), right before asking the
 * auth server for it, and withdrawPasswordWrites as soon as it answers: a
 * change it refused before storing (a weak or same password) leaves its row,
 * which must not wait out its 60 seconds.
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

export async function allowPasswordWrite(service: ServiceClient, userId: string): Promise<void> {
    const { error } = await service.from("auth_password_writes").insert({ user_id: userId });
    if (error) throw new Error(`password write not allowed: ${error.message}`);
}

export async function withdrawPasswordWrites(service: ServiceClient, userId: string): Promise<void> {
    const { error } = await service.from("auth_password_writes").delete().eq("user_id", userId);
    if (error) reportOrderError(new Error(`password write not withdrawn: ${error.message}`), { operation: "password-write-withdraw" });
}
