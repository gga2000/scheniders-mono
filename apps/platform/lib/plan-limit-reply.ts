import { z } from "zod";
import { isPlanFeature, type PlanFeature } from "@scheniders/shared/plan-features";

/**
 * A route's answer when the shop's month of an allowance is used up
 * (lib/plan-allowance.ts planLimitBody, HTTP 403): the switch whose upgrade
 * moment it opens, and the shop's own numbers.
 */
const PlanLimitReplySchema = z.object({
    error: z.literal("plan_limit_reached"),
    feature: z.string().refine(isPlanFeature),
    used: z.number(),
    limit: z.number(),
});

export interface PlanLimitReply {
    feature: PlanFeature;
    used: number;
    limit: number;
}

/** The plan limit a reply carries, or null for any other answer. */
export function planLimitOf(body: unknown): PlanLimitReply | null {
    const reply = PlanLimitReplySchema.safeParse(body);
    if (!reply.success || !isPlanFeature(reply.data.feature)) return null;
    return { feature: reply.data.feature, used: reply.data.used, limit: reply.data.limit };
}
