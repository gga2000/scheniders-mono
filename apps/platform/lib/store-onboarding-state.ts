import type { StoreConfigV2 } from "@scheniders/shared";

/**
 * The live store is still the default one published at sign-up
 * (template.source "signup"): its merchant has never published it. Their
 * first publish drops the stamp (publish_store_config_v2).
 */
export function isSignupDefault(published: Pick<StoreConfigV2, "template"> | null | undefined): boolean {
    return published?.template?.source === "signup";
}

/** What the onboarding check reads of the live store config. */
export interface OnboardingConfigView {
    template?: StoreConfigV2["template"];
    brand_kit?: { identity?: { logo_url?: string | null } | null } | null;
}

/**
 * Has this store been through onboarding? A store with no config, or only the
 * default one published at sign-up and no draft, still goes to the wizard.
 * The merchant's first publish drops the stamp, so a shop opened from the
 * setup guide stays out of it.
 *
 * A sign-up store that already shows the merchant's own logo stays out of it
 * too. Sign-up never sets a logo; the setup guide's shop step and Settings
 * save the name and logo straight onto the live store, without a draft
 * (PATCH /api/tenant/identity), and the guide then opens the shop from the
 * editor. Sending that shop to the wizard would ask «شنو تبيع؟» again and
 * could seed a new look over its name and logo.
 *
 * Kept apart from starter-store so the /store page can ask without bundling
 * every template.
 */
export function needsStoreOnboarding(published: OnboardingConfigView | null, draft: unknown): boolean {
    if (draft) return false;
    if (!published) return true;
    return isSignupDefault(published) && !published.brand_kit?.identity?.logo_url?.trim();
}
