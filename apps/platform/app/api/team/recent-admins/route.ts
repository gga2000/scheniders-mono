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
        role: z.string(),
        joined_at: z.string().nullable(),
        invited_at: z.string().nullable(),
        // An embedded row comes back as an object, or as a one-row list.
        user_profiles: z
            .union([memberProfile, z.array(memberProfile)])
            .nullable()
            .transform((profile) => (Array.isArray(profile) ? (profile[0] ?? null) : profile)),
    }),
);
const grantRows = z.array(z.object({ tenant_id: z.string(), user_id: z.string(), created_at: z.string() }));
const promotionRows = z.array(z.object({ tenant_id: z.string(), user_id: z.string(), promoted_at: z.string() }));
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
 * The other members of these shops who joined, were made admin, or were given
 * an extra permission, in the last RECENT_ADMIN_DAYS days (a thief's side door
 * is an employee given system or export access, security review round 4,
 * TI-R4-03). Joining is the membership's own date; a promotion is the bell's
 * "role changed to admin" line (log_team_notification writes one for every
 * role change, whoever made it), read through team_recent_admin_promotions; an
 * extra permission is a user_permissions row granted in the window. Platform
 * staff are left out: a shop admin cannot remove them, and they are no thief's.
 */
async function recentAdminsOf(service: ServiceClient, userId: string, tenantIds: string[]): Promise<RecentAdmin[]> {
    const since = Date.now() - RECENT_ADMIN_DAYS * 24 * 60 * 60 * 1000;
    const sinceIso = new Date(since).toISOString();
    const [members, promotions, shops, grants] = await Promise.all([
        service
            .from("tenant_members")
            .select("tenant_id, user_id, role, joined_at, invited_at, user_profiles!tenant_members_user_id_fkey(display_name, email, role)")
            .in("tenant_id", tenantIds)
            .eq("status", "active")
            .neq("user_id", userId),
        service.rpc("team_recent_admin_promotions", { p_tenant_ids: tenantIds, p_since: sinceIso }),
        service.from("tenants").select(`id, ${SHOP_IDENTITY_COLUMNS}`).in("id", tenantIds),
        service.from("user_permissions").select("tenant_id, user_id, created_at").in("tenant_id", tenantIds).eq("is_granted", true).gte("created_at", sinceIso),
    ]);
    if (members.error) throw new Error(`tenant_members read failed: ${members.error.message}`);
    if (promotions.error) throw new Error(`team_recent_admin_promotions failed: ${promotions.error.message}`);
    if (shops.error) throw new Error(`tenants read failed: ${shops.error.message}`);
    if (grants.error) throw new Error(`user_permissions read failed: ${grants.error.message}`);

    const grantedAt = new Map<string, string[]>();
    for (const row of grantRows.parse(grants.data ?? [])) {
        const key = `${row.tenant_id}:${row.user_id}`;
        grantedAt.set(key, [...(grantedAt.get(key) ?? []), row.created_at]);
    }

    const promotedAt = new Map<string, string[]>();
    for (const row of promotionRows.parse(promotions.data ?? [])) {
        const key = `${row.tenant_id}:${row.user_id}`;
        promotedAt.set(key, [...(promotedAt.get(key) ?? []), row.promoted_at]);
    }
    const shopName = new Map(shopRows.parse(shops.data ?? []).map((row) => [row.id, shopIdentityFromRow(row).name]));

    return memberRows
        .parse(members.data ?? [])
        .filter((member) => member.user_profiles?.role !== "super_admin")
        .flatMap((member) => {
            const joined = member.joined_at ?? member.invited_at;
            const key = `${member.tenant_id}:${member.user_id}`;
            const grants = grantedAt.get(key) ?? [];
            const addedAt = latest([joined, ...(promotedAt.get(key) ?? []), ...grants], since);
            if (!addedAt) return [];
            return [
                {
                    tenantId: member.tenant_id,
                    shop: shopName.get(member.tenant_id) ?? "",
                    userId: member.user_id,
                    role: member.role,
                    extraPermissions: grants.length,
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
 * page lists the people added to the owner's shops in the last 30 days (or
 * given extra permissions), with a Remove (components/auth/reset-recent-admins.tsx).
 * A thief who held a session may have made their own account an admin, or an
 * employee with system access, before the owner noticed (security review
 * round 3, R3-01 and round 4, TI-R4-03); the new password does not take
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
