// =====================================================================
// Which plan opens each store editor tool (plans phase 2, round 3)
// =====================================================================
// The tier map Ali approved (12-10): smart versions, audiences, A/B tests,
// scheduled changes and loyalty are Business; version history, languages,
// bundles, free gift, tracking messages, redirects, cart recovery and the
// design tools are Team. Everything else in the editor is open on Start.
// A screen whose tool the plan does not open shows the locked card, unless
// the store already runs it: then the screen stays open so the merchant
// can switch it off (freeze, never take away).
// =====================================================================

import type { PlanFeature } from "@scheniders/shared/plan-features";
import type { StoreConfigV2, VariantCondition } from "@scheniders/shared";
import type { SettingsSectionId } from "./page-tree";

/** The plan switch behind each settings screen; absent = open on every plan. */
export const SETTING_PLAN_FEATURE: Partial<Record<SettingsSectionId, PlanFeature>> = {
    segments: "store.versions",
    experiments: "store.versions",
    scheduled: "store.versions",
    versions: "store.design",
    i18n: "store.languages",
    bundles: "store.growth",
    free_gift: "store.growth",
    order_status: "store.growth",
    redirects: "store.growth",
    cart_recovery: "carts.recovery",
    loyalty: "loyalty.referrals",
};

/**
 * True when the store already runs what a locked screen edits, so the
 * screen must stay reachable to switch it off. Screens that only look
 * (version history, translations) never count: there is nothing to stop.
 */
export function settingInUse(id: SettingsSectionId, config: StoreConfigV2): boolean {
    const commerce = config.commerce;
    switch (id) {
        case "segments":
            return config.segments.length > 0;
        case "experiments":
            return config.experiments.some((e) => e.status === "running" || e.status === "paused");
        case "scheduled":
            return config.schedules.length > 0;
        case "bundles":
            return (commerce?.bundles ?? []).some((b) => b.enabled !== false);
        case "free_gift":
            return commerce?.free_gift?.enabled === true;
        case "order_status":
            return Object.keys(commerce?.order_status_narratives ?? {}).length > 0;
        case "redirects":
            return (config.redirects ?? []).length > 0;
        case "cart_recovery":
            return commerce?.cart_recovery?.enabled === true;
        case "loyalty":
            return commerce?.loyalty?.enabled === true || commerce?.referral?.enabled === true;
        default:
            return false;
    }
}

/**
 * The plan switch a section version (or visibility rule) of this kind needs:
 * by language on Team's languages, by device on Team's design tools, and
 * every other rule (dates, audiences, A/B, governorate, product, category,
 * page) with Business's smart versions.
 */
export function variantKindFeature(kind: VariantCondition["kind"]): PlanFeature {
    if (kind === "locale") return "store.languages";
    if (kind === "breakpoint") return "store.design";
    return "store.versions";
}
