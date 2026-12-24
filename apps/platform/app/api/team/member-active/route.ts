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
    active: z.boolean(),
    /** From /api/auth/step-up, when the paused member is an admin and the caller had to prove it is them first. */
    step_up_token: z.string().min(1).max(200).optional(),
});

/**
 * POST /api/team/member-active { tenantId, userId, active, step_up_token? }:
 * pauses a member or brings them back (Settings › Team, and the people a
 * smaller plan has no seat for). Pausing an active admin shuts them out like
 * removing them does, so it needs the same fresh proof
 * (lib/auth/step-up-admin.ts). set_team_member_active runs as the caller,
 * checks they administer every shop of the member, and refuses an admin's
 * pause without the grant written here.
 */
async function handlePOST(request: Request): Promise<NextResponse> {
    const accessToken = bearerTokenOf(request);
    if (!accessToken) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    const { user, error: authError } = await verifyAccessToken(accessToken);
    if (authError || !user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 400 });
    const { tenantId, userId, active, step_up_token: stepUpToken } = parsed.data;
    if (userId === user.id) return NextResponse.json({ success: false, error: "cannot_pause_self" }, { status: 403 });

    const service = createSupabaseServiceClient();
    const pausesAdmin = !active && (await isActiveAdmin(service, tenantId, userId));
    const proof = await proofToTakeAdminAway(service, bearerStepUpSession(request, user.id), pausesAdmin, stepUpToken);
    if (!proof) return adminLossStepUpRequired();

    return withSpentProof(service, proof, async () => {
        const grants = pausesAdmin ? createTypedSupabaseServiceClient() : null;
        const grantId = grants ? await allowAdminGrant(grants, { tenantId, userId, grantedBy: user.id }) : null;
        try {
            const { error } = await createSupabaseServerClientWithToken(accessToken).rpc("set_team_member_active", { p_user_id: userId, p_is_active: active });
            // A paused person holds no seat: bringing one back into a full team is refused.
            if (error?.hint === "TEAM_LIMIT") return NextResponse.json({ success: false, code: "team_full" }, { status: 402 });
            if (error) {
                const status = error.code === "42501" ? 403 : error.code === "P0002" ? 404 : 400;
                return NextResponse.json({ success: false, error: "not_changed" }, { status });
            }
            return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
        } finally {
            if (grants && grantId) await withdrawAdminGrant(grants, grantId);
        }
    });
}

export const POST = withFailureReport("api/team/member-active POST", handlePOST);
