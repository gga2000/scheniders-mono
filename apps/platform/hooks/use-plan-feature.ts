"use client";

import { effectivePlan, featurePlan, hasFeature, type FeaturePlan, type PlanFeature } from "@scheniders/shared/plan-features";
import type { PlanKey } from "@scheniders/shared/plans";
import { useTenant } from "@/hooks/use-tenant";

export interface PlanFeatureState {
    /** True while the shop is not read yet: the server checks again, so nothing flashes locked on a paying shop. */
    allowed: boolean;
    /** The lowest plan that opens the tool. */
    needs: FeaturePlan;
    /** The plan the shop's tools follow (a trial counts as Team); null until read. */
    plan: PlanKey | null;
}

/** Whether the shop's plan opens `feature` (packages/shared/src/plan-features.ts). */
export function usePlanFeature(feature: PlanFeature): PlanFeatureState {
    const { data: tenant } = useTenant();
    return {
        allowed: tenant ? hasFeature(tenant, feature) : true,
        needs: featurePlan(feature),
        plan: tenant ? effectivePlan(tenant) : null,
    };
}
