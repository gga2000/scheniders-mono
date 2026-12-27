import { z } from "zod";
import { authedFetch } from "@/lib/authed-fetch";
import { EMAIL_UNPROVEN } from "@/lib/email-unproven";
import type { UserRole } from "@/lib/permissions";

/**
 * Browser side of making someone a shop admin (lib/auth/step-up-admin.ts):
 * the team routes answer `step_up_required` until the admin proves it is
 * them, and the page then shows "Confirm it's you"
 * (components/auth/step-up-dialog.tsx, purpose "admin", or "adminRevoke" for
 * taking an admin down or out) and asks again with its token.
 */

const refusalReply = z.object({ code: z.string().optional() });

/** Whether a team route's refusal asks for the step-up first. */
export function asksForStepUp(body: unknown): boolean {
    const refusal = refusalReply.safeParse(body);
    return refusal.success && refusal.data.code === "step_up_required";
}

/** Whether a team route refuses because the owner's own email is not confirmed yet (the page then opens useConfirmEmailStore's window). */
export function asksForOwnEmail(body: unknown): boolean {
    const refusal = refusalReply.safeParse(body);
    return refusal.success && refusal.data.code === EMAIL_UNPROVEN;
}

/** A request body with the step-up token added, when there is one. */
export function withStepUpToken<T extends object>(body: T, stepUpToken: string | undefined): T & { step_up_token?: string } {
    return stepUpToken === undefined ? body : { ...body, step_up_token: stepUpToken };
}

export type MemberRemoval = { ok: true } | { ok: false; reason: "step_up" | "failed"; message?: string };

/**
 * Takes a member out of a shop the caller administers (POST
 * /api/team/remove-member); removing an admin answers step_up_required until
 * the proof comes (R4-AUTH-03).
 */
export async function removeTeamMember(tenantId: string, userId: string, stepUpToken?: string): Promise<MemberRemoval> {
    const res = await authedFetch("/api/team/remove-member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(withStepUpToken({ tenantId, userId }, stepUpToken)),
    });
    if (res.ok) return { ok: true };
    const body: unknown = await res.json().catch(() => null);
    if (asksForStepUp(body)) return { ok: false, reason: "step_up" };
    const detail = z.object({ error: z.string() }).safeParse(body);
    return { ok: false, reason: "failed", message: detail.success ? detail.data.error : undefined };
}

export type RoleChange = { ok: true } | { ok: false; reason: "step_up" | "failed" };

/** Sets a member's role in the admin's active shop (POST /api/team/member-role). */
export async function changeMemberRole(userId: string, role: UserRole, stepUpToken?: string): Promise<RoleChange> {
    const res = await authedFetch("/api/team/member-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(withStepUpToken({ userId, role }, stepUpToken)),
    });
    if (res.ok) return { ok: true };
    const body: unknown = await res.json().catch(() => null);
    return { ok: false, reason: asksForStepUp(body) ? "step_up" : "failed" };
}

export type ActiveChange = { ok: true } | { ok: false; reason: "step_up" | "full" | "failed" };

/**
 * Pauses a member or brings them back (POST /api/team/member-active);
 * pausing an admin answers step_up_required until the proof comes.
 */
export async function setMemberActive(tenantId: string, userId: string, active: boolean, stepUpToken?: string): Promise<ActiveChange> {
    const res = await authedFetch("/api/team/member-active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(withStepUpToken({ tenantId, userId, active }, stepUpToken)),
    });
    if (res.ok) return { ok: true };
    const body: unknown = await res.json().catch(() => null);
    if (asksForStepUp(body)) return { ok: false, reason: "step_up" };
    const refusal = refusalReply.safeParse(body);
    return { ok: false, reason: refusal.success && refusal.data.code === "team_full" ? "full" : "failed" };
}
