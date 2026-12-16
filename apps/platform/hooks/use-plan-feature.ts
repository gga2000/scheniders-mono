"use client";

import { effectivePlan, hasFeature, switchNeeds, switchOpen, switchTryUntil, type FeaturePlan, type PlanFeature } from "@scheniders/shared/plan-features";
import type { PlanKey } from "@scheniders/shared/plans";
import { usePlanSwitches } from "@/hooks/use-plan-switches";
import { useTenant } from "@/hooks/use-tenant";

export interface PlanFeatureState {
    /** True while the shop is not read yet: the server checks again, so nothing flashes locked on a paying shop. */
    allowed: boolean;
    /** The lowest plan that opens the tool, as the database says. */
    needs: FeaturePlan;
    /** The plan the shop's tools follow (a trial counts as Team); null until read. */
    plan: PlanKey | null;
    /** When the shop is trying the tool (staff opened it for a while), the end of the try. */
    tryUntil: string | null;
}

/**
 * Whether the shop may use `feature`: the database's answer
 * (public.my_plan_switches), which follows the plans page and any try staff
 * opened for this shop. Until it answers, the starting rule in
 * packages/shared/src/plan-features.ts stands in, so a paying shop's screens
 * do not flash locked.
 */
export function usePlanFeature(feature: PlanFeature): PlanFeatureState {
    const { data: tenant } = useTenant();
    const { data: switches } = usePlanSwitches();
    const fromDatabase = switches ? switchOpen(switches, feature) : null;
    return {
        allowed: fromDatabase ?? (tenant ? hasFeature(tenant, feature) : true),
        needs: switchNeeds(switches, feature),
        plan: tenant ? effectivePlan(tenant) : null,
        tryUntil: switchTryUntil(switches, feature),
    };
}

/** The lowest plan that opens `feature` now (the plans page can move it). */
export function useFeatureNeeds(feature: PlanFeature): FeaturePlan {
    const { data: switches } = usePlanSwitches();
    return switchNeeds(switches, feature);
}

/**
 * Whether the shop may use `feature`, once the database has answered: null
 * until then. For screens that must not guess either way (the Offers page
 * shows its lock only on a known "no", and reads its data only on a known "yes").
 */
export function usePlanFeatureKnown(feature: PlanFeature): boolean | null {
    const { data: tenant } = useTenant();
    const switches = usePlanSwitches();
    if (!tenant) return null;
    if (switches.data) return switchOpen(switches.data, feature) ?? hasFeature(tenant, feature);
    // The database could not be read: the starting rule, as the server checks again.
    if (switches.isError) return hasFeature(tenant, feature);
    return null;
}
