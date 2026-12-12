import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2, type StoreConfigV2 } from "@scheniders/shared";
import { SETTING_PLAN_FEATURE, settingInUse, variantKindFeature } from "./setting-plan";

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
