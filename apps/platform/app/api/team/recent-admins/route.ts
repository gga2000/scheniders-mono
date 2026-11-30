import { NextResponse } from "next/server";
import { z } from "zod";
import { SHOP_IDENTITY_COLUMNS, shopIdentityFromRow } from "@scheniders/shared";
import { withFailureReport } from "@/lib/job-monitor";
import { createSupabaseServiceClient, verifyAccessToken } from "@/lib/supabase-server";
import { bearerTokenOf } from "@/lib/auth/step-up";
import type { RecentAdmin } from "@/lib/recent-admins-client";

export const dynamic = "force-dynamic";

/** How far back the page looks: a thief's admin from the weeks before the reset. */
const RECENT_ADMIN_DAYS = 30;

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

const adminShopRows = z.array(z.object({ tenant_id: z.string() }));
const profileRow = z.object({ is_active: z.boolean().nullable() }).nullable();
const memberProfile = z.object({ display_name: z.string().nullable(), email: z.string().nullable(), role: z.string().nullable() });
const memberRows = z.array(
    z.object({
        tenant_id: z.string(),
        user_id: z.string(),
        joined_at: z.string().nullable(),
        invited_at: z.string().nullable(),
        // An embedded row comes back as an object, or as a one-row list.
        user_profiles: z
            .union([memberProfile, z.array(memberProfile)])
            .nullable()
            .transform((profile) => (Array.isArray(profile) ? (profile[0] ?? null) : profile)),
    }),
);
const promotionRows = z.array(z.object({ tenant_id: z.string(), entity_id: z.string().nullable(), created_at: z.string() }));
const shopRows = z.array(
    z.object({
        id: z.string(),
        business_name: z.string().nullable().optional(),
        branding_logo_url: z.string().nullable().optional(),
        identity_name: z.string().nullable().optional(),
        identity_logo_url: z.string().nullable().optional(),
    }),
);

function latest(dates: (string | null)[], since: number): string | null {
    const inWindow = dates.filter((date): date is string => date !== null && Date.parse(date) >= since);
    return inWindow.length > 0 ? inWindow.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b)) : null;
}

/** The shops this person is an active admin of (an inactive profile is admin of none, F-087). */
async function adminShopsOf(service: ServiceClient, userId: string): Promise<string[]> {
    const [profile, shops] = await Promise.all([
        service.from("user_profiles").select("is_active").eq("id", userId).maybeSingle(),
        service.from("tenant_members").select("tenant_id").eq("user_id", userId).eq("role", "admin").eq("status", "active"),
    ]);
    if (profile.error) throw new Error(`user_profiles read failed: ${profile.error.message}`);
    if (shops.error) throw new Error(`tenant_members read failed: ${shops.error.message}`);
    const me = profileRow.parse(profile.data);
    if (!me || me.is_active === false) return [];
    return adminShopRows.parse(shops.data ?? []).map((row) => row.tenant_id);
}

/**
 * The other admins of these shops who joined as admin, or were made admin,
 * in the last RECENT_ADMIN_DAYS days. Joining is the membership's own date; a
 * promotion is the bell's "role changed to admin" line (log_team_notification
 * writes one for every role change, whoever made it). Platform staff are left
 * out: a shop admin cannot remove them, and they are no thief's.
 */
async function recentAdminsOf(service: ServiceClient, userId: string, tenantIds: string[]): Promise<RecentAdmin[]> {
    const since = Date.now() - RECENT_ADMIN_DAYS * 24 * 60 * 60 * 1000;
    const sinceIso = new Date(since).toISOString();
    const [members, promotions, shops] = await Promise.all([
        service
            .from("tenant_members")
            .select("tenant_id, user_id, joined_at, invited_at, user_profiles!tenant_members_user_id_fkey(display_name, email, role)")
            .in("tenant_id", tenantIds)
            .eq("role", "admin")
            .eq("status", "active")
            .neq("user_id", userId),
        service
            .from("notifications")
            .select("tenant_id, entity_id, created_at")
            .in("tenant_id", tenantIds)
            .eq("type", "team.role_changed")
            .eq("payload->>new_role", "admin")
            .gte("created_at", sinceIso),
        service.from("tenants").select(`id, ${SHOP_IDENTITY_COLUMNS}`).in("id", tenantIds),
    ]);
    if (members.error) throw new Error(`tenant_members read failed: ${members.error.message}`);
    if (promotions.error) throw new Error(`notifications read failed: ${promotions.error.message}`);
    if (shops.error) throw new Error(`tenants read failed: ${shops.error.message}`);

    const promotedAt = new Map<string, string[]>();
    for (const row of promotionRows.parse(promotions.data ?? [])) {
        if (!row.entity_id) continue;
        const key = `${row.tenant_id}:${row.entity_id}`;
        promotedAt.set(key, [...(promotedAt.get(key) ?? []), row.created_at]);
    }
    const shopName = new Map(shopRows.parse(shops.data ?? []).map((row) => [row.id, shopIdentityFromRow(row).name]));

    return memberRows
        .parse(members.data ?? [])
        .filter((member) => member.user_profiles?.role !== "super_admin")
        .flatMap((member) => {
            const joined = member.joined_at ?? member.invited_at;
            const addedAt = latest([joined, ...(promotedAt.get(`${member.tenant_id}:${member.user_id}`) ?? [])], since);
            if (!addedAt) return [];
            return [
                {
                    tenantId: member.tenant_id,
                    shop: shopName.get(member.tenant_id) ?? "",
                    userId: member.user_id,
                    name: member.user_profiles?.display_name ?? null,
                    email: member.user_profiles?.email ?? null,
                    addedAt,
                },
            ];
        })
        .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

/**
 * GET /api/team/recent-admins: after a forgot-password reset, the new-password
 * page lists the admins added to the owner's shops in the last 30 days, with
 * a Remove (components/auth/reset-recent-admins.tsx). A thief who held a
 * session may have made their own account an admin before the owner
 * noticed (security review round 3, R3-01); the new password does not take
 * them out of the shop. Only shops the caller is an active admin of, read on
 * the server; never a shop the request names.
 */
async function handleGET(request: Request): Promise<NextResponse> {
    const token = bearerTokenOf(request);
    if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    const { user, error } = await verifyAccessToken(token);
    if (error || !user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const service = createSupabaseServiceClient();
    const tenantIds = await adminShopsOf(service, user.id);
    const admins = tenantIds.length === 0 ? [] : await recentAdminsOf(service, user.id, tenantIds);
    return NextResponse.json({ success: true, data: admins }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withFailureReport("api/team/recent-admins GET", handleGET);
