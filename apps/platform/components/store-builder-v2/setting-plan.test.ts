import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2, type StoreConfigV2 } from "@scheniders/shared";
import {
    SETTING_PLAN_FEATURE,
    sectionNeedsLibrary,
    sectionTypesInUse,
    settingInUse,
    variantKindFeature,
} from "./setting-plan";

/*
 * Plans phase 2, round 3: which plan opens each store editor tool, and when
 * a locked screen must stay reachable because the store still runs it.
 */

function config(patch: Partial<StoreConfigV2>): StoreConfigV2 {
    return { ...emptyStoreConfigV2(), ...patch };
}

describe("SETTING_PLAN_FEATURE", () => {
    it("puts smart versions and loyalty on Business, the rest of the locked screens on Team", () => {
        expect(SETTING_PLAN_FEATURE.experiments).toBe("store.versions");
        expect(SETTING_PLAN_FEATURE.segments).toBe("store.versions");
        expect(SETTING_PLAN_FEATURE.scheduled).toBe("store.versions");
        expect(SETTING_PLAN_FEATURE.loyalty).toBe("loyalty.referrals");
        expect(SETTING_PLAN_FEATURE.versions).toBe("store.design");
        expect(SETTING_PLAN_FEATURE.i18n).toBe("store.languages");
        expect(SETTING_PLAN_FEATURE.cart_recovery).toBe("carts.recovery");
    });

    it("leaves the basics open on every plan", () => {
        for (const id of ["brand_kit", "health", "shipping", "discounts", "pixels", "custom_pages", "nav"] as const) {
            expect(SETTING_PLAN_FEATURE[id]).toBeUndefined();
        }
    });
});

describe("settingInUse", () => {
    it("is false on a fresh store", () => {
        const c = config({});
        for (const id of Object.keys(SETTING_PLAN_FEATURE) as (keyof typeof SETTING_PLAN_FEATURE)[]) {
            expect(settingInUse(id, c)).toBe(false);
        }
    });

    it("sees a running or paused test, not a draft or finished one", () => {
        const exp = (status: "draft" | "running" | "paused" | "completed") =>
            config({ experiments: [{ status } as StoreConfigV2["experiments"][number]] });
        expect(settingInUse("experiments", exp("running"))).toBe(true);
        expect(settingInUse("experiments", exp("paused"))).toBe(true);
        expect(settingInUse("experiments", exp("draft"))).toBe(false);
        expect(settingInUse("experiments", exp("completed"))).toBe(false);
    });

    it("sees loyalty or referrals switched on, and a live free gift", () => {
        expect(settingInUse("loyalty", config({ commerce: { loyalty: { enabled: true } } }))).toBe(true);
        expect(settingInUse("loyalty", config({ commerce: { referral: { enabled: true } } }))).toBe(true);
        expect(settingInUse("loyalty", config({ commerce: { loyalty: { enabled: false } } }))).toBe(false);
        expect(settingInUse("free_gift", config({ commerce: { free_gift: { enabled: true } } }))).toBe(true);
    });

    it("sees redirects and an enabled bundle", () => {
        expect(settingInUse("redirects", config({ redirects: [{ from: "/a", to: "/b" }] }))).toBe(true);
        const bundle = { id: "b", product_ids: ["p1", "p2"], kind: "percent" as const, value: 10 };
        expect(settingInUse("bundles", config({ commerce: { bundles: [bundle] } }))).toBe(true);
        expect(settingInUse("bundles", config({ commerce: { bundles: [{ ...bundle, enabled: false }] } }))).toBe(false);
    });

    it("never holds version history or translations open: there is nothing to switch off", () => {
        const c = config({ enabled_locales: ["ar", "en", "ku"] });
        expect(settingInUse("versions", c)).toBe(false);
        expect(settingInUse("i18n", c)).toBe(false);
    });
});

describe("variantKindFeature", () => {
    it("opens language and device versions on Team, every other rule on Business", () => {
        expect(variantKindFeature("locale")).toBe("store.languages");
        expect(variantKindFeature("breakpoint")).toBe("store.design");
        for (const kind of ["time_window", "audience", "ab_test", "governorate", "product", "category", "page"] as const) {
            expect(variantKindFeature(kind)).toBe("store.versions");
        }
    });
});

describe("Start's 20 basic sections (round 4)", () => {
    const section = (type: string) => ({ id: type, type, enabled: true, base: {}, label: "" });

    it("reads every section type on the store's pages and custom pages", () => {
        const types = sectionTypesInUse(
            config({
                pages: [{ page_id: "home", sections: [section("hero_video"), section("product_grid")] }],
                custom_pages: [{ id: "c1", slug: "eid", sections: [section("countdown_card")] }],
            }),
        );
        expect([...types].sort()).toEqual(["countdown_card", "hero_video", "product_grid"]);
    });

    it("needs Team's library only for a type that is not basic, not a page part and not on the store", () => {
        const none = new Set<string>();
        expect(sectionNeedsLibrary({ type: "hero_video", category: "hero" }, none)).toBe(true);
        expect(sectionNeedsLibrary({ type: "hero_video", category: "hero" }, new Set(["hero_video"]))).toBe(false);
        expect(sectionNeedsLibrary({ type: "product_grid", category: "products" }, none)).toBe(false);
        expect(sectionNeedsLibrary({ type: "pdp_buy_box", category: "page" }, none)).toBe(false);
        expect(sectionNeedsLibrary({ type: "order_confirmation", category: "conversion" }, none)).toBe(false);
        expect(sectionNeedsLibrary({ type: "exit_intent_offer", category: "conversion" }, none)).toBe(true);
        expect(sectionNeedsLibrary({ type: "newsletter_inline", category: "conversion" }, none)).toBe(true);
        expect(sectionNeedsLibrary({ type: "post_purchase_offer", category: "conversion" }, none)).toBe(true);
    });
});
