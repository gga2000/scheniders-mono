import { describe, expect, it } from "vitest";
import { isSignupDefault, needsStoreOnboarding } from "./store-onboarding-state";

describe("needsStoreOnboarding", () => {
    const signupDefault = { template: { direction_id: "kinetic-ink", version: 1, source: "signup" as const } };
    const built = { template: { direction_id: "kinetic-ink", version: 1 } };

    it("sends a store with no config to the wizard", () => {
        expect(needsStoreOnboarding(null, null)).toBe(true);
    });
    it("still sends a store showing only the sign-up default to the wizard", () => {
        expect(needsStoreOnboarding(signupDefault, null)).toBe(true);
    });
    it("leaves a store with a draft or a merchant-built config alone", () => {
        expect(needsStoreOnboarding(signupDefault, { schema_version: 2 })).toBe(false);
        expect(needsStoreOnboarding(built, null)).toBe(false);
        expect(needsStoreOnboarding({}, null)).toBe(false);
    });
    it("leaves a sign-up store alone once it shows the merchant's own logo (setup guide, Settings)", () => {
        const named = (logo_url?: string) => ({ ...signupDefault, brand_kit: { identity: { name: "بيت الحقائب", logo_url } } });
        expect(needsStoreOnboarding(named("https://cdn.example/bags.png"), null)).toBe(false);
        // A name alone is what sign-up writes too.
        expect(needsStoreOnboarding(named(), null)).toBe(true);
        expect(needsStoreOnboarding(named("  "), null)).toBe(true);
    });
});

describe("isSignupDefault", () => {
    it("is the store published at sign-up and never by its merchant", () => {
        expect(isSignupDefault({ template: { direction_id: "kinetic-ink", version: 1, source: "signup" } })).toBe(true);
        expect(isSignupDefault({ template: { direction_id: "kinetic-ink", version: 1 } })).toBe(false);
        expect(isSignupDefault({})).toBe(false);
        expect(isSignupDefault(null)).toBe(false);
    });
});
