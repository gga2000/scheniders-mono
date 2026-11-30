import { NextResponse } from "next/server";
import { z } from "zod";
import { reportOrderError } from "@/lib/order-telemetry";
import type { createSupabaseServiceClient, createTypedSupabaseServiceClient } from "@/lib/supabase-server";
import { spendFreshProof, STEP_UP_REQUIRED, type FreshProof, type StepUpSession } from "@/lib/auth/step-up";

/**
 * Making someone a store admin is what a stolen session (a phished computer
 * sign-in) would do to keep the shop after the owner resets the password and
 * signs out everywhere (security review round 3, R3-01). So the admin who
 * does it proves it is them first, as for a new password (lib/auth/step-up.ts):
 * inviting someone as admin (/api/team/invite, also bringing a removed member
 * back and sending an admin invite again), creating a login as admin
 * (/api/auth/create-user), and changing a member's role to admin
 * (/api/team/member-role). The database refuses the last one from the browser
 * without this server's say-so (migration 20261130100399).
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;
/** team_admin_grants is in the generated types, so its queries are checked against them. */
type TypedServiceClient = ReturnType<typeof createTypedSupabaseServiceClient>;

const NO_PROOF_NEEDED: FreshProof = { proofId: null };

const stepUpTokenSchema = z.object({ step_up_token: z.string().min(1).max(200) });

/** The step-up token a request body carries (from /api/auth/step-up), if any. */
export function stepUpTokenOf(body: unknown): string | undefined {
    const parsed = stepUpTokenSchema.safeParse(body);
    return parsed.success ? parsed.data.step_up_token : undefined;
}

/**
 * Whether the caller may give `role`: anything but admin needs nothing; admin
 * needs a password sign-in of moments ago, or a step-up proof of this
 * session, spent here. Null: answer adminStepUpRequired(). `session` is the
 * bearer token's (bearerStepUpSession); without one nothing can be proven.
 */
export async function proofToGiveRole(
    service: ServiceClient,
    session: StepUpSession | null,
    role: string,
    token: string | undefined,
): Promise<FreshProof | null> {
    if (role !== "admin") return NO_PROOF_NEEDED;
    if (!session) return null;
    return spendFreshProof(service, session, token);
}

/** The browser then shows "Confirm it's you" (components/auth/step-up-dialog.tsx) and asks again with the token. */
export function adminStepUpRequired(): NextResponse {
    return NextResponse.json({ error: "قبل ما تخلّي أحد مسؤول بالمتجر، لازم نتأكد انه انت.", code: STEP_UP_REQUIRED }, { status: 403 });
}

export interface AdminGrant {
    tenantId: string;
    /** The member being made admin. */
    userId: string;
    /** The admin whose proof was just spent; only their own session can use it. */
    grantedBy: string;
}

/**
 * The database's permission for `grantedBy` to make `userId` an admin of
 * `tenantId`, once, in the next 60 seconds (team_admin_grants, migration
 * 20261130100301; the trigger of 20261130100399 spends it and refuses the
 * change without one). Write it only once the proof is spent, right before
 * the change, after clearing the shop's expired ones; answers its id for
 * withdrawAdminGrant.
 */
export async function allowAdminGrant(service: TypedServiceClient, grant: AdminGrant): Promise<string> {
    const { error: sweepError } = await service.from("team_admin_grants").delete().eq("tenant_id", grant.tenantId).lt("expires_at", new Date().toISOString());
    if (sweepError) throw new Error(`expired admin grants not cleared: ${sweepError.message}`);
    const { data, error } = await service
        .from("team_admin_grants")
        .insert({ tenant_id: grant.tenantId, user_id: grant.userId, granted_by: grant.grantedBy })
        .select("id");
    if (error) throw new Error(`admin grant not written: ${error.message}`);
    const [row] = data;
    if (!row) throw new Error("admin grant not written: no row came back");
    return row.id;
}

/**
 * Removes the permission once the change has run, whether it spent it or
 * not, so an unused one does not wait out its 60 seconds. A failure is only
 * reported: the row runs out by itself.
 */
export async function withdrawAdminGrant(service: TypedServiceClient, grantId: string): Promise<void> {
    const { error } = await service.from("team_admin_grants").delete().eq("id", grantId);
    if (error) reportOrderError(new Error(`admin grant not withdrawn: ${error.message}`), { operation: "team-admin-grant-withdraw" });
}
