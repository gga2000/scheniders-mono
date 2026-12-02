import { verifyAccessToken, createSupabaseServiceClient } from "@/lib/supabase-server";
import { NextResponse } from "next/server";
import { tenantMemberRoleFor } from "@/lib/tenant-member-role";
import { withFailureReport } from "@/lib/job-monitor";
import { isTeamLimitError, teamLimitResponse } from "@/lib/team-invites";
import { bearerStepUpSession, spendFreshProof, STEP_UP_REQUIRED, withSpentProof } from "@/lib/auth/step-up";

type Admin = ReturnType<typeof createSupabaseServiceClient>;

const ALLOWED_ROLES = new Set(["admin", "employee", "viewer"]);

/**
 * Verify the caller is a super-admin: an active admin_users row with the
 * super_admin role, the staff list that only the service role writes. The
 * profile's own role is not read: it is a column an admin-granting path could
 * set, and a platform administrator is whoever the staff list says
 * (security review round 4, R4-ST-02). Returns { admin, userId } or an error response.
 */
async function requireSuperAdmin(request: Request) {
    const token = request.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) return { error: NextResponse.json({ error: "Not authorized" }, { status: 401 }) };
    const { user, error: authError } = await verifyAccessToken(token);
    if (authError || !user) return { error: NextResponse.json({ error: "Not authorized" }, { status: 401 }) };
    const admin = createSupabaseServiceClient();
    const { data: staff } = await admin.from("admin_users").select("admin_role, is_active").eq("user_id", user.id).maybeSingle();
    // A deactivated row keeps its session, so is_active is checked here too (F-087).
    if (staff?.admin_role !== "super_admin" || staff.is_active !== true) {
        return { error: NextResponse.json({ error: "Super-admins only" }, { status: 403 }) };
    }
    return { admin: admin as Admin, userId: user.id, session: bearerStepUpSession(request, user.id) };
}

/** List pending access requests + all tenants (for the approve picker). */
async function handleGET(request: Request) {
    const ctx = await requireSuperAdmin(request);
    if (ctx.error) return ctx.error;
    const { admin } = ctx;

    const [{ data: requests }, { data: tenants }] = await Promise.all([
        admin.from("access_requests").select("id, user_id, email, name, status, created_at")
            .eq("status", "pending").order("created_at", { ascending: false }),
        admin.from("tenants").select("id, business_name").order("business_name"),
    ]);
    return NextResponse.json({ requests: requests ?? [], tenants: tenants ?? [] });
}

/**
 * Approve a request: provision the user into a tenant with a role. Letting
 * someone into a shop is what a stolen session would do to plant a way in, so
 * the super admin proves it is them first (step-up, R4-ST-03): a password
 * sign-in of moments ago, or a proof from /api/auth/step-up.
 */
async function handlePOST(request: Request) {
    const ctx = await requireSuperAdmin(request);
    if (ctx.error) return ctx.error;
    const { admin, userId, session } = ctx;

    const body = await request.json().catch(() => ({}));
    const proof = session ? await spendFreshProof(admin, session, typeof body.step_up_token === "string" ? body.step_up_token : undefined) : null;
    if (!proof) {
        return NextResponse.json({ error: "قبل ما نوافق على الطلب، لازم نتأكد انه انت.", code: STEP_UP_REQUIRED }, { status: 403 });
    }
    return withSpentProof(admin, proof, () => approveRequest(admin, userId, body));
}

async function approveRequest(admin: Admin, userId: string, body: Record<string, unknown>): Promise<NextResponse> {
    const requestId = String(body.requestId ?? "");
    const tenantId = String(body.tenantId ?? "");
    const role = typeof body.role === "string" && ALLOWED_ROLES.has(body.role) ? body.role : "employee";
    if (!requestId || !tenantId) return NextResponse.json({ error: "Missing requestId or tenantId" }, { status: 400 });

    const { data: req } = await admin.from("access_requests")
        .select("id, user_id, email, name, status").eq("id", requestId).single();
    if (!req) return NextResponse.json({ error: "Request not found" }, { status: 404 });
    if (req.status !== "pending") return NextResponse.json({ error: "Already reviewed" }, { status: 409 });

    const now = new Date().toISOString();
    const displayName = req.name || req.email.split("@")[0];

    // Provision: profile → membership (profile must exist first for the FK).
    const { error: profileErr } = await admin.from("user_profiles").upsert({
        id: req.user_id, email: req.email, display_name: displayName, role, current_tenant_id: tenantId,
    });
    if (profileErr) return NextResponse.json({ error: profileErr.message }, { status: 400 });

    // The membership role is admin | employee | viewer; `role` is the profile role.
    const { error: memberErr } = await admin.from("tenant_members").upsert(
        { tenant_id: tenantId, user_id: req.user_id, role: tenantMemberRoleFor(role), status: "active", joined_at: now, invited_by: userId },
        { onConflict: "tenant_id,user_id" },
    );
    // The store's plan has no free seat (team_seat_guard).
    if (isTeamLimitError(memberErr)) return teamLimitResponse();
    if (memberErr) return NextResponse.json({ error: memberErr.message }, { status: 400 });

    await admin.from("access_requests")
        .update({ status: "approved", reviewed_by: userId, reviewed_at: now, updated_at: now })
        .eq("id", requestId);

    return NextResponse.json({ success: true });
}

/** Reject a request. */
async function handleDELETE(request: Request) {
    const ctx = await requireSuperAdmin(request);
    if (ctx.error) return ctx.error;
    const { admin, userId } = ctx;

    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    await admin.from("access_requests")
        .update({ status: "rejected", reviewed_by: userId, reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", id);
    return NextResponse.json({ success: true });
}

export const GET = withFailureReport("api/admin/access-requests GET", handleGET);
export const POST = withFailureReport("api/admin/access-requests POST", handlePOST);
export const DELETE = withFailureReport("api/admin/access-requests DELETE", handleDELETE);
