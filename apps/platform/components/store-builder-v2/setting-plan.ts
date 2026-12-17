// =====================================================================
// Which plan opens each store editor tool (plans phase 2, rounds 3 and 4)
// =====================================================================
// The tier map Ali approved (12-10): smart versions, audiences, A/B tests,
// scheduled changes and loyalty are Business; version history, languages,
// bundles, free gift, tracking messages, redirects, cart recovery and the
// design tools are Team. Everything else in the editor is open on Start.
// A screen whose tool the plan does not open shows the locked card, unless
// the store already runs it: then the screen stays open so the merchant
// can switch it off (freeze, never take away).
//
// Round 4, Start's small allowances: 20 basic sections, 2 custom pages and
// 1 discount code switched on at a time. What the store already has over
// them stays and keeps running; only adding more waits for Team.
// =====================================================================

import type { PlanFeature } from "@scheniders/shared/plan-features";
import type { StoreConfigV2, VariantCondition } from "@scheniders/shared";
import type { SectionManifestEntry } from "@/lib/sections-manifest";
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

/** Custom pages a Start store adds (config.custom_pages, hidden ones too). */
export const START_CUSTOM_PAGES = 2;

/** Discount codes a Start store keeps switched on at once (config.commerce.discounts). */
export const START_ACTIVE_CODES = 1;

/**
 * The 20 basic sections Start adds, out of the full library (Ali's map:
 * "60+ sections, Start 20 basic"): the cover, the product grid, the trust
 * rows and reviews, the shop's story, questions, photos and video. A type
 * the store's look already runs stays addable on Start (sectionNeedsLibrary).
 */
export const START_SECTION_TYPES: ReadonlySet<string> = new Set([
    "hero_image",
    "hero_card_float",
    "product_grid",
    "trust_strip",
    "trust_badge_row",
    "product_reviews",
    "testimonial_cards",
    "announcement_bar",
    "category_grid",
    "faq_accordion",
    "faq_contact_split",
    "accordion_richtext",
    "feature_grid",
    "pillars_grid",
    "image_gallery",
    "video_block",
    "brand_story",
    "about_block",
    "delivery_promise",
    "sticky_cta_bar",
]);

/**
 * A part of the page itself: the product page's photos and buy box, the
 * cart, the checkout, tracking, search, policies and the order confirmation.
 * The order path never locks, so these are open on every plan and are not
 * among the 20.
 */
export function isPagePart(entry: Pick<SectionManifestEntry, "type" | "category">): boolean {
    return entry.category === "page" || entry.type === "order_confirmation";
}

/** Every section type on the store's pages and custom pages. */
export function sectionTypesInUse(config: StoreConfigV2): Set<string> {
    const types = new Set<string>();
    for (const page of [...config.pages, ...(config.custom_pages ?? [])]) {
        for (const section of page.sections) types.add(section.type);
    }
    return types;
}

/**
 * True when adding this section needs Team's full library: it is not one of
 * Start's 20, not a part of the page, and the store does not already show
 * one (a type the store runs, from its look or its trial, stays addable).
 */
export function sectionNeedsLibrary(
    entry: Pick<SectionManifestEntry, "type" | "category">,
    inUse: ReadonlySet<string>,
): boolean {
    return !isPagePart(entry) && !START_SECTION_TYPES.has(entry.type) && !inUse.has(entry.type);
}
