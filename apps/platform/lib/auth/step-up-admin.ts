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
 * without this server's say-so (migration 20261130033340).
 *
 * The mirror (security review round 4, R4-AUTH-03): taking an active admin's
 * access away, by demoting them (/api/team/member-role) or removing them
 * (/api/team/remove-member), needs the same proof, so a stolen session cannot
 * lock the real admins out. The database holds that too, with the same grant
 * (migration 20261130151500).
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
    return proofWhen(role === "admin", service, session, token);
}

/**
 * The proof for taking an admin's access away (R4-AUTH-03): demoting or
 * removing a member who is an active admin needs it, anyone else nothing.
 * Null: answer adminLossStepUpRequired().
 */
export async function proofToTakeAdminAway(
    service: ServiceClient,
    session: StepUpSession | null,
    targetIsAdmin: boolean,
    token: string | undefined,
): Promise<FreshProof | null> {
    return proofWhen(targetIsAdmin, service, session, token);
}

async function proofWhen(needed: boolean, service: ServiceClient, session: StepUpSession | null, token: string | undefined): Promise<FreshProof | null> {
    if (!needed) return NO_PROOF_NEEDED;
    if (!session) return null;
    return spendFreshProof(service, session, token);
}

const membershipRow = z.object({ role: z.string(), status: z.string() });

/**
 * Whether `userId` is an active admin of `tenantId`, which is what the
 * database's tenant_members_admin_loss_needs_grant guards. Read with the
 * service role, never from the request.
 */
export async function isActiveAdmin(service: ServiceClient, tenantId: string, userId: string): Promise<boolean> {
    const { data, error } = await service.from("tenant_members").select("role, status").eq("tenant_id", tenantId).eq("user_id", userId).maybeSingle();
    if (error) throw new Error(`member role not read: ${error.message}`);
    const row = membershipRow.safeParse(data);
    return row.success && row.data.role === "admin" && row.data.status === "active";
}

/** The browser then shows "Confirm it's you" (components/auth/step-up-dialog.tsx) and asks again with the token. */
export function adminStepUpRequired(): NextResponse {
    return NextResponse.json({ error: "قبل ما تخلّي أحد مسؤول بالمتجر، لازم نتأكد انه انت.", code: STEP_UP_REQUIRED }, { status: 403 });
}

/** The same dialog, asked before an admin is demoted or removed. */
export function adminLossStepUpRequired(): NextResponse {
    return NextResponse.json({ error: "قبل ما تشيل صلاحية المسؤول من أحد، لازم نتأكد انه انت.", code: STEP_UP_REQUIRED }, { status: 403 });
}

export interface AdminGrant {
    tenantId: string;
    /** The member being made admin, or the admin being demoted or removed. */
    userId: string;
    /** The admin whose proof was just spent; only their own session can use it. */
    grantedBy: string;
}

/**
 * The database's permission for `grantedBy` to make `userId` an admin of
 * `tenantId`, once, in the next 60 seconds (team_admin_grants, migration
 * 20261130031221; the trigger of 20261130033340 spends it and refuses the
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
