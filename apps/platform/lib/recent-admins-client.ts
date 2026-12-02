import { z } from "zod";
import { authedFetch } from "@/lib/authed-fetch";
import { removeTeamMember } from "@/lib/team-admin-client";

/**
 * Browser side of the post-reset list (components/auth/reset-recent-admins.tsx):
 * the members added to the owner's shops in the last 30 days
 * (GET /api/team/recent-admins), and their removal through the same route as
 * Settings › Team's Remove (POST /api/team/remove-member).
 */

const recentAdmin = z.object({
    tenantId: z.string(),
    shop: z.string(),
    userId: z.string(),
    role: z.string(),
    /** Extra permissions granted to them in the last 30 days. */
    extraPermissions: z.number().int().nonnegative(),
    name: z.string().nullable(),
    email: z.string().nullable(),
    /** When they joined, were made admin or were given extra access: the latest within the 30 days. */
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

export type AdminRemoval = { ok: true } | { ok: false; reason: "step_up" | "failed" };

/** Removing an admin asks for the owner's proof first (R4-AUTH-03): "step_up" until `stepUpToken` comes. */
export async function removeRecentAdmin(admin: Pick<RecentAdmin, "tenantId" | "userId">, stepUpToken?: string): Promise<AdminRemoval> {
    const removal = await removeTeamMember(admin.tenantId, admin.userId, stepUpToken);
    return removal.ok ? removal : { ok: false, reason: removal.reason };
}
