import type { createSupabaseServiceClient } from "@/lib/supabase-server";

/** Whether the account is somebody's in the app already: an owner's, or a team member's. Throws when that cannot be read. */
export async function hasProfile(db: ReturnType<typeof createSupabaseServiceClient>, userId: string): Promise<boolean> {
    const { data, error } = await db.from("user_profiles").select("id").eq("id", userId).maybeSingle();
    if (error) throw new Error(`Profile not read: ${error.message}`);
    return data !== null;
}
