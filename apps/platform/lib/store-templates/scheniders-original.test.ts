import { describe, expect, it } from "vitest";
import { findStarterPhotos, starterPhotosToSwap } from "@scheniders/shared";
import { runHealthChecks } from "@scheniders/shared/health-rules";
import { STORE_TEMPLATES } from "./index";
import { ORIGINAL_ID, originalTemplate } from "./scheniders-original";
import { SIGNUP_TEMPLATE_ID, buildStarterStoreConfigV2 } from "@/lib/starter-store";

const types = (page: keyof typeof originalTemplate.pages) => (originalTemplate.pages[page] ?? []).map((s) => s.type);
const base = (page: keyof typeof originalTemplate.pages, type: string) =>
    (originalTemplate.pages[page] ?? []).find((s) => s.type === type)?.base ?? {};

describe("the original («الأصلي»)", () => {
    it("is the default: first in the picker and the look sign-up publishes", () => {
        expect(STORE_TEMPLATES[0].id).toBe(ORIGINAL_ID);
        expect(SIGNUP_TEMPLATE_ID).toBe(ORIGINAL_ID);
    });

    it("keeps the original store's look: yellow buttons on cream, the live fonts", () => {
        expect(originalTemplate.brand_kit.colors.primary).toBe("#f7db17");
        expect(originalTemplate.brand_kit.colors.surface).toBe("#fdf8ef");
        expect(originalTemplate.brand_kit.typography.display).toBe("Readex Pro");
    });

    it("keeps the starter photos (hero, spotlights, about)", () => {
        expect(String(base("home", "hero_card_float").bg_image_url)).toMatch(/store-templates\/scheniders\/.+\.webp$/);
        expect(types("home")).toEqual(
            expect.arrayContaining(["hero_card_float", "category_spotlight_pair", "product_grid", "testimonial_cards", "pillars_grid", "about_spotlight", "cta_banner", "faq_contact_split"]),
        );
    });

    it("runs the live product page: express layout, order dock, promise band", () => {
        expect(base("product", "pdp_direct_order")).toMatchObject({ layout: "express", cta_layout: "dock", promise_layout: "band", show_arrival_day: true });
        expect(types("product")).toContain("sticky_cta_bar");
    });

    it("carries none of one shop's own claims or data", () => {
        const pdp = base("product", "pdp_direct_order");
        for (const key of ["offer_clock", "receipt_gift_i18n", "return_promise_i18n", "payment_soon", "orders_proof", "scent_card"]) {
            expect(pdp).not.toHaveProperty(key);
        }
        expect(base("product", "product_reviews")).not.toHaveProperty("review_curation");
        expect(originalTemplate.globals.promo_bar).toBeUndefined();
        expect(JSON.stringify(originalTemplate)).not.toMatch(/شنايدر|Scheniders|9647779703832/);
    });

    it("namespaces its ids", () => {
        const ids = [
            originalTemplate.globals.header.id,
            originalTemplate.globals.footer.id,
            ...Object.values(originalTemplate.pages).flatMap((stack) => (stack ?? []).map((s) => s.id)),
        ];
        expect(ids.every((id) => id.startsWith(`__${ORIGINAL_ID}-`))).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it("a sign-up store opens on it with the trade's words and is asked to swap its photos", () => {
        const cfg = buildStarterStoreConfigV2({ templateId: SIGNUP_TEMPLATE_ID, packId: "kids", businessName: "مكعبات", source: "signup" });
        expect(cfg.template).toMatchObject({ direction_id: ORIGINAL_ID, pack_id: "kids" });
        const spots = starterPhotosToSwap(cfg);
        expect(spots.length).toBeGreaterThan(0);
        expect(spots.some((s) => s.page_id === "home" && s.section_type === "hero_card_float" && s.field === "bg_image_url")).toBe(true);
        const check = runHealthChecks(cfg).checks.find((c) => c.id === "starter_photos_swapped");
        expect(check?.status).toBe("warn");
        expect(check?.fix_action?.go_to).toMatchObject({ kind: "section", page_id: spots[0].page_id, section_id: spots[0].section_id });
    });

    it("a store not seeded from a template is never asked, even on the same photos", () => {
        const cfg = buildStarterStoreConfigV2({ templateId: SIGNUP_TEMPLATE_ID, packId: "general", businessName: "x", source: "signup" });
        const own = { ...cfg, template: undefined };
        expect(findStarterPhotos(own).length).toBeGreaterThan(0);
        expect(starterPhotosToSwap(own)).toEqual([]);
        expect(runHealthChecks(own).checks.find((c) => c.id === "starter_photos_swapped")?.status).toBe("pass");
    });
});
