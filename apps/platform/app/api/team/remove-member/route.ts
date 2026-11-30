import { NextResponse } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { bearerStepUpSession, bearerTokenOf, withSpentProof } from "@/lib/auth/step-up";
import { adminLossStepUpRequired, allowAdminGrant, isActiveAdmin, proofToTakeAdminAway, withdrawAdminGrant } from "@/lib/auth/step-up-admin";
import { createSupabaseServerClientWithToken, createSupabaseServiceClient, createTypedSupabaseServiceClient, verifyAccessToken } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
    tenantId: z.uuid(),
    userId: z.uuid(),
    /** From /api/auth/step-up, when the removed member is an admin and the caller had to prove it is them first. */
    step_up_token: z.string().min(1).max(200).optional(),
});

/**
 * POST /api/team/remove-member { tenantId, userId, step_up_token? }: an admin
 * takes a member out of one of their shops (Settings › Team's Remove, and the
 * post-reset list of new admins). Removing an active admin needs the caller's
 * fresh proof (lib/auth/step-up-admin.ts): a stolen session must not empty a
 * shop of its real admins (security review round 4, R4-AUTH-03). The removal
 * itself is remove_team_member run as the caller (their access token), which
 * checks the caller administers `tenantId` and keeps the last admin; the
 * database refuses an active admin's removal from the browser without the
 * grant written here (migration 20261130151323). Answers step_up_required
 * (403) until the proof comes.
 */
async function handlePOST(request: Request): Promise<NextResponse> {
    const accessToken = bearerTokenOf(request);
    if (!accessToken) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    const { user, error: authError } = await verifyAccessToken(accessToken);
    if (authError || !user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 400 });
    const { tenantId, userId, step_up_token: stepUpToken } = parsed.data;
    if (userId === user.id) return NextResponse.json({ success: false, error: "cannot_remove_self" }, { status: 403 });

    const service = createSupabaseServiceClient();
    const targetIsAdmin = await isActiveAdmin(service, tenantId, userId);
    const proof = await proofToTakeAdminAway(service, bearerStepUpSession(request, user.id), targetIsAdmin, stepUpToken);
    if (!proof) return adminLossStepUpRequired();

    return withSpentProof(service, proof, async () => {
        const grants = targetIsAdmin ? createTypedSupabaseServiceClient() : null;
        const grantId = grants ? await allowAdminGrant(grants, { tenantId, userId, grantedBy: user.id }) : null;
        try {
            const { error } = await createSupabaseServerClientWithToken(accessToken).rpc("remove_team_member", { p_tenant_id: tenantId, p_user_id: userId });
            if (error) {
                const status = error.code === "42501" ? 403 : error.code === "P0002" ? 404 : 400;
                return NextResponse.json({ success: false, error: error.message }, { status });
            }
            return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
        } finally {
            if (grants && grantId) await withdrawAdminGrant(grants, grantId);
        }
    });
}

export const POST = withFailureReport("api/team/remove-member POST", handlePOST);
