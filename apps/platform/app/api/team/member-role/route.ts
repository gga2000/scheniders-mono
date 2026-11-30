import { NextResponse } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { bearerStepUpSession, bearerTokenOf, withSpentProof } from "@/lib/auth/step-up";
import { adminLossStepUpRequired, adminStepUpRequired, allowAdminGrant, isActiveAdmin, proofToGiveRole, proofToTakeAdminAway, withdrawAdminGrant } from "@/lib/auth/step-up-admin";
import { createSupabaseServerClientWithToken, createSupabaseServiceClient, createTypedSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
    userId: z.uuid(),
    role: z.enum(["admin", "employee", "viewer"]),
    /** From /api/auth/step-up, when the admin had to prove it is them first. */
    step_up_token: z.string().min(1).max(200).optional(),
});

const updatedRows = z.array(z.object({ user_id: z.string() }));

interface RoleChange {
    tenantId: string;
    callerId: string;
    accessToken: string;
    userId: string;
    role: "admin" | "employee" | "viewer";
    /** An active admin is being demoted: the database wants a grant for that, too. */
    takesAdminAway: boolean;
}

/**
 * The change itself, as the admin (their access token), so the database
 * holds it to its rules: RLS (an admin of this shop), the tenant_members
 * guard (never one's own row, a platform administrator only by one) and,
 * for admin, the permission written just before (migration 20261130033340).
 * The bell names the admin who did it (log_team_notification reads auth.uid()).
 */
async function changeRole(change: RoleChange): Promise<NextResponse> {
    const grants = change.role === "admin" || change.takesAdminAway ? createTypedSupabaseServiceClient() : null;
    const grantId = grants ? await allowAdminGrant(grants, { tenantId: change.tenantId, userId: change.userId, grantedBy: change.callerId }) : null;
    try {
        const asAdmin = createSupabaseServerClientWithToken(change.accessToken);
        const { data, error } = await asAdmin
            .from("tenant_members")
            .update({ role: change.role })
            .eq("tenant_id", change.tenantId)
            .eq("user_id", change.userId)
            .select("user_id");
        if (error) {
            const refused = error.code === "42501";
            return NextResponse.json({ success: false, error: error.message }, { status: refused ? 403 : 400 });
        }
        if (updatedRows.parse(data ?? []).length === 0) {
            return NextResponse.json({ success: false, error: "member_not_found" }, { status: 404 });
        }
        return NextResponse.json({ success: true, data: { userId: change.userId, role: change.role } }, { headers: { "Cache-Control": "no-store" } });
    } finally {
        if (grants && grantId) await withdrawAdminGrant(grants, grantId);
    }
}

/**
 * POST /api/team/member-role { userId, role, step_up_token? }: an admin
 * changes a member's role in their active shop (Settings › Team, the edit
 * member window). Making someone admin needs the admin's fresh proof
 * (lib/auth/step-up-admin.ts): a stolen session must not plant an admin who
 * keeps the shop after the owner's password reset (security review round 3,
 * R3-01). The shop is the caller's own active one, never one the request
 * names. Answers step_up_required (403) until the proof comes. Taking an
 * active admin down to employee or viewer asks for it too (R4-AUTH-03).
 */
async function handlePOST(request: Request): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const accessToken = bearerTokenOf(request);
    if (!accessToken) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 400 });
    const { userId, role, step_up_token: stepUpToken } = parsed.data;
    if (userId === caller.userId) {
        return NextResponse.json({ success: false, error: "cannot_change_own_role" }, { status: 403 });
    }

    const service = createSupabaseServiceClient();
    // An active admin made anything but admin loses the shop: that asks for
    // the same proof as making one (R4-AUTH-03). Staying admin changes nothing.
    const targetIsAdmin = await isActiveAdmin(service, caller.tenantId, userId);
    const session = bearerStepUpSession(request, caller.userId);
    const takesAway = targetIsAdmin && role !== "admin";
    const proof = takesAway ? await proofToTakeAdminAway(service, session, true, stepUpToken) : await proofToGiveRole(service, session, role, stepUpToken);
    if (!proof) return takesAway ? adminLossStepUpRequired() : adminStepUpRequired();
    return withSpentProof(service, proof, () => changeRole({ tenantId: caller.tenantId, callerId: caller.userId, accessToken, userId, role, takesAdminAway: takesAway }));
}

export const POST = withFailureReport("api/team/member-role POST", handlePOST);
