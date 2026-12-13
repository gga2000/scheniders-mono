import { z } from "zod";
import { PLAN_ALLOWANCES, type PlanAllowanceKind } from "@scheniders/shared/plan-features";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/**
 * Start's monthly allowances (plans phase 2, round 5): chat photos read into
 * orders and Prime statements imported, per Baghdad month, with the numbers
 * on plan_limits. The database counts and decides (take_screenshot_read,
 * plan_allowance, trg_plan_statement_limit); this is the server's door to it.
 * A refusal answers with planLimitBody, which opens the upgrade moment of the
 * allowance's switch in the browser.
 */

const AllowanceSchema = z.object({ used: z.number(), limit: z.number().nullable() });
const TakenSchema = z.object({ allowed: z.boolean(), used: z.number(), limit: z.number().nullable(), month: z.string() });

export type Allowance = z.infer<typeof AllowanceSchema>;

/** A photo read taken from the month, or why not. */
export type ScreenshotRead =
    | { ok: true; month: string }
    | { ok: false; used: number; limit: number }
    | { ok: false; error: string };

/** Takes one photo read for the shop; refused when its plan's month is used up. */
export async function takeScreenshotRead(db: ServiceClient, tenantId: string): Promise<ScreenshotRead> {
    const { data, error } = await db.rpc("take_screenshot_read", { p_tenant_id: tenantId });
    const taken = TakenSchema.safeParse(data);
    if (error || !taken.success) return { ok: false, error: error?.message ?? "unexpected answer from take_screenshot_read" };
    if (taken.data.allowed) return { ok: true, month: taken.data.month };
    return { ok: false, used: taken.data.used, limit: taken.data.limit ?? taken.data.used };
}

/**
 * Gives back a read that never happened (the AI day refused it, or the read
 * failed), so a shop is only counted for photos it got an order from. A
 * failure here is logged, never thrown: the photo's own answer matters more.
 */
export async function giveBackScreenshotRead(db: ServiceClient, tenantId: string, month: string): Promise<void> {
    const { error } = await db.rpc("give_back_screenshot_read", { p_tenant_id: tenantId, p_month: month });
    if (error) console.error(`[plan-allowance] could not give back a photo read for ${tenantId}: ${error.message}`);
}

/** What the shop used of an allowance this month, and its plan's limit (null = none). */
export async function readPlanAllowance(
    db: ServiceClient,
    tenantId: string,
    kind: PlanAllowanceKind,
): Promise<{ ok: true; allowance: Allowance } | { ok: false; error: string }> {
    const { data, error } = await db.rpc("plan_allowance", { p_tenant_id: tenantId, p_kind: kind });
    const read = AllowanceSchema.safeParse(data);
    if (error || !read.success) return { ok: false, error: error?.message ?? "unexpected answer from plan_allowance" };
    return { ok: true, allowance: read.data };
}

/** True when the allowance's month is used up. */
export function allowanceUsedUp({ used, limit }: Allowance): boolean {
    return limit !== null && used >= limit;
}

/** The body a route answers with when the month's allowance is used up (HTTP 403). */
export function planLimitBody(kind: PlanAllowanceKind, used: number, limit: number) {
    return { success: false, error: "plan_limit_reached", feature: PLAN_ALLOWANCES[kind], used, limit } as const;
}

/** True when a write failed on Start's statement limit (trg_plan_statement_limit). */
export function isStatementLimitError(error: { message?: string } | null | undefined): boolean {
    return error?.message === "plan_limit_statements";
}
