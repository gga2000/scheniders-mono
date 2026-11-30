import { z } from "zod";
import { authedFetch } from "@/lib/authed-fetch";
import { supabase } from "@/lib/supabase";

/**
 * Browser side of the post-reset admins list (components/auth/reset-recent-admins.tsx):
 * the admins added to the owner's shops in the last 30 days
 * (GET /api/team/recent-admins), and their removal with the same database
 * function as Settings › Team's Remove (remove_team_member, which checks the
 * caller administers the shop).
 */

const recentAdmin = z.object({
    tenantId: z.string(),
    shop: z.string(),
    userId: z.string(),
    name: z.string().nullable(),
    email: z.string().nullable(),
    /** When they joined as admin, or were made admin: the latest within the 30 days. */
    addedAt: z.string(),
});
export type RecentAdmin = z.infer<typeof recentAdmin>;

const listReply = z.object({ success: z.literal(true), data: z.array(recentAdmin) });

/** Throws when the server cannot say: the page then says it could not check. */
export async function loadRecentAdmins(): Promise<RecentAdmin[]> {
    const res = await authedFetch("/api/team/recent-admins", { cache: "no-store" });
    const reply = listReply.safeParse(await res.json().catch(() => null));
    if (!reply.success) throw new Error(`recent admins unavailable (${res.status})`);
    return reply.data.data;
}

export type AdminRemoval = { ok: true } | { ok: false; message: string };

export async function removeRecentAdmin(admin: Pick<RecentAdmin, "tenantId" | "userId">): Promise<AdminRemoval> {
    const { error } = await supabase.rpc("remove_team_member", { p_tenant_id: admin.tenantId, p_user_id: admin.userId });
    return error ? { ok: false, message: error.message } : { ok: true };
}
