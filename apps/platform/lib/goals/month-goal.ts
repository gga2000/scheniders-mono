import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

/** A shop's goal for the month: orders that came in, or sales that were delivered (IQD). */
export const monthGoalSchema = z.object({
    kind: z.enum(["orders", "sales"]),
    amount: z.number().int().positive(),
});
export type MonthGoal = z.infer<typeof monthGoalSchema>;
export type MonthGoalKind = MonthGoal["kind"];

export const MAX_MONTH_GOAL: Record<MonthGoalKind, number> = { orders: 100_000, sales: 100_000_000_000 };

export const monthGoalKey = (tenantId: string | null) => ["month-goal", tenantId] as const;

/** Null while there is none, and for a goal in sales read by someone who may not see the shop's money. */
export async function readMonthGoal(client: SupabaseClient, tenantId: string): Promise<MonthGoal | null> {
    const { data, error } = await client.from("store_month_goals").select("kind, amount").eq("tenant_id", tenantId).maybeSingle();
    if (error) throw error;
    return data && monthGoalSchema.parse(data);
}
