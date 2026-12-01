import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { verifyAccessToken } from "@/lib/supabase-server";
import { resolveActiveTenant, SUPPORT_VIEW_READ_ONLY } from "@/lib/auth/resolve-active-tenant";
import type { UserRole } from "@/lib/permissions";
import type { WaseetAccess } from "@/lib/waseet-access";

/**
 * Whether this store may use the one platform Al-Waseet account. Every
 * /api/waseet route talks to that single account (its invoices, parcels and
 * city map), so a store not listed in WASEET_SHARED_ACCOUNT_TENANT_IDS would
 * otherwise read or change another store's courier business.
 */
export function waseetAccountAllows(tenantId: string): boolean {
    const allowed = (env.WASEET_SHARED_ACCOUNT_TENANT_IDS ?? "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    return allowed.includes(tenantId.toLowerCase());
}

/** Look-ups (cities, regions, statuses, the city map): anyone on the team who ships. */
export const WASEET_READ_ROLES: readonly UserRole[] = ["admin", "super_admin", "employee"];
/** The account's invoices and money: store admins only. */
export const WASEET_MONEY_ROLES: readonly UserRole[] = ["admin", "super_admin"];
/** Changing what every store on the account shares: store admins only. */
export const WASEET_ADMIN_ROLES: readonly UserRole[] = ["admin", "super_admin"];

/**
 * What the caller may do with the shared account, for the screens that offer
 * it (Settings › Al-Waseet, Finances › Payouts), so a store that is not
 * switched on sees why instead of buttons that can only fail. The same rules
 * authorizeWaseetCaller applies, as answers instead of refusals.
 */
export function waseetAccessFor(tenantId: string, role: UserRole, readOnly: boolean): WaseetAccess {
    const enabled = waseetAccountAllows(tenantId);
    const may = (roles: readonly UserRole[]) => enabled && !readOnly && roles.includes(role);
    return {
        enabled,
        canRead: may(WASEET_READ_ROLES),
        canManage: may(WASEET_ADMIN_ROLES),
        canSeeMoney: may(WASEET_MONEY_ROLES),
    };
}

export type WaseetMember =
    | { ok: true; userId: string; tenantId: string; role: UserRole; readOnly: boolean }
    | { ok: false; response: NextResponse };

/** A signed-in active member of a store, in their current store. */
export async function resolveWaseetMember(request: NextRequest): Promise<WaseetMember> {
    const token = request.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) {
        return { ok: false, response: NextResponse.json({ success: false, error: "Missing Authorization header" }, { status: 401 }) };
    }
    const { user, error } = await verifyAccessToken(token);
    if (error || !user) {
        return { ok: false, response: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }) };
    }
    const active = await resolveActiveTenant(user.id);
    if (!active.ok) {
        return { ok: false, response: NextResponse.json({ success: false, error: active.error }, { status: active.status }) };
    }
    return { ok: true, userId: user.id, tenantId: active.tenantId, role: active.role, readOnly: active.readOnly };
}

export type WaseetCaller =
    | { ok: true; userId: string; tenantId: string; role: UserRole }
    | { ok: false; response: NextResponse };

/**
 * The caller of a /api/waseet route: a signed-in active member, with one of
 * `roles` in their current store, of a store allowed the shared account.
 */
export async function authorizeWaseetCaller(request: NextRequest, roles: readonly UserRole[]): Promise<WaseetCaller> {
    const member = await resolveWaseetMember(request);
    if (!member.ok) return member;
    // Waseet calls reach the courier; a look-only support view never does.
    if (member.readOnly) {
        return { ok: false, response: NextResponse.json({ success: false, error: SUPPORT_VIEW_READ_ONLY }, { status: 403 }) };
    }
    if (!roles.includes(member.role)) {
        return { ok: false, response: NextResponse.json({ success: false, error: "You do not have permission for this" }, { status: 403 }) };
    }
    if (!waseetAccountAllows(member.tenantId)) {
        return {
            ok: false,
            response: NextResponse.json({ success: false, error: "This store is not set up to use Al-Waseet" }, { status: 403 }),
        };
    }
    return { ok: true, userId: member.userId, tenantId: member.tenantId, role: member.role };
}
