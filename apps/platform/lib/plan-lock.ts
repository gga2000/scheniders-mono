import { isPlanFeature, type PlanFeature } from "@scheniders/shared/plan-features";

/**
 * The tool the database refused because the shop's plan does not open it
 * (public.require_plan_feature raises plan_locked_<tool>), or null for any
 * other error.
 */
export function planLockedFeature(error: { message?: string } | null | undefined): PlanFeature | null {
    const key = /plan_locked_([a-z.]+)/.exec(error?.message ?? "")?.[1];
    return key && isPlanFeature(key) ? key : null;
}
