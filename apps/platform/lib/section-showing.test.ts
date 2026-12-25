/// <reference types="vitest/globals" />
import { describe, expect, it } from "vitest";
import type { SectionInstance } from "@scheniders/shared";
import { getManifestEntry } from "./sections-manifest";
import { needsMerchant, sectionsNotShowing, unfinishedLabels } from "./section-showing";

const section = (type: string, base: Record<string, unknown> = {}, rest: Partial<SectionInstance> = {}): SectionInstance => ({
    id: type,
    type,
    enabled: true,
    base: { ...(getManifestEntry(type)?.defaultProps as Record<string, unknown>), ...base },
    ...rest,
});

const read = (s: SectionInstance, undrawn: string[] = [], onProductPage = false) =>
    sectionsNotShowing([s], new Set(undrawn), { onProductPage }).get(s.id);

describe("why a section isn't showing", () => {
    it("says nothing about a section the preview drew, or has not measured", () => {
        expect(read(section("device_stage"))).toBeUndefined();
    });

    it("says what the shop still needs when a section draws nothing", () => {
        const state = read(section("spec_compare"), ["spec_compare"]);
        expect(state).toMatchObject({ why: "empty", waitsFor: "shop", needs: { at: "products" } });
        expect(state && needsMerchant(state)).toBe(true);
    });

    it("leaves out a section that is switched off, and one that floats over the page", () => {
        expect(read(section("spec_compare", {}, { enabled: false }), ["spec_compare"])).toBeUndefined();
        expect(getManifestEntry("sticky_cta_bar")?.overlay).toBe(true);
        expect(read(section("sticky_cta_bar"), ["sticky_cta_bar"])).toBeUndefined();
    });

    it("is quiet about a section that comes and goes with the product or the shopper", () => {
        for (const [type, onProductPage] of [["pdp_variants", true], ["car_check", true], ["pdp_related_products", true], ["seen_lately", false]] as const) {
            const state = read(section(type), [type], onProductPage);
            expect(state && needsMerchant(state), type).toBe(false);
        }
    });

    it("speaks up on a product's page when it is the shop that lacks something", () => {
        const state = read(section("spec_compare"), ["spec_compare"], true);
        expect(state && needsMerchant(state)).toBe(true);
    });

    it("goes by the product on its page, and by the shop elsewhere, for a section that says so", () => {
        const onHome = read(section("room_fit"), ["room_fit"]);
        const onProduct = read(section("room_fit"), ["room_fit"], true);
        expect(onHome && needsMerchant(onHome)).toBe(true);
        expect(onProduct).toMatchObject({ waitsFor: "product", needs: { at: "products" } });
    });

    it("calls the gift sheet of a store that opens it another way no fault", () => {
        const state = read(section("gift_flow", { teaser_heading_i18n: undefined, teaser_body_i18n: undefined }), ["gift_flow"]);
        expect(state).toMatchObject({ why: "empty", waitsFor: "moment" });
    });

    it("names the settings that keep a section off the page", () => {
        const { items } = getManifestEntry("faq_accordion")?.defaultProps as { items: Record<string, unknown>[] };
        const state = read(section("faq_accordion", { items: [items[0], { ...items[1], q_i18n: { ar: 7 } }] }));
        expect(state).toEqual({ why: "unfinished", fields: [{ key: "q_i18n", item: 2 }] });
        if (state?.why !== "unfinished") throw new Error("expected missing settings");
        expect(unfinishedLabels("faq_accordion", state.fields, "en")).toBe("Question (2)");
    });
});
