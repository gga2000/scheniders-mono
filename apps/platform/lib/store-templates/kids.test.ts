import { describe, expect, it } from "vitest";
import { getSection } from "@scheniders/sections";
import { activeSizeCharts, suggestSize } from "@scheniders/shared";
import { adaptKidsPack, kidsTemplate } from "./kids";
import { CONTENT_PACKS, resolveContentPack } from "./content-packs";
import { kidsPack } from "./content-packs/kids";
import { buildStarterStoreConfigV2, recommendedTemplateForVertical } from "@/lib/starter-store";
import { packIdFor } from "@/lib/business-types";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import { STORE_TEMPLATES } from "./index";

const home = kidsTemplate.pages.home ?? [];
const product = kidsTemplate.pages.product ?? [];
const category = kidsTemplate.pages.category ?? [];
const search = kidsTemplate.pages.search ?? [];
const base = (stack: typeof home, type: string) =>
    stack.find((s) => s.type === type)?.base as Record<string, unknown> | undefined;

describe("kids template", () => {
    it("is the hero, the age slider, the grid by age, the promises and the cart bar", () => {
        expect(home.map((s) => s.type)).toEqual(["hero_menu", "age_picker", "age_grid", "trust_strip", "cart_bar"]);
        // The hero's button jumps to the slider, which carries that anchor.
        expect(base(home, "hero_menu")?.cta_href).toBe("#age");
        expect(category.map((s) => s.type)).toEqual(["age_picker", "age_grid", "cart_bar"]);
    });

    it("buys from the product page with the kids panel", () => {
        expect(product.map((s) => s.type)).toEqual(["pdp_gallery", "pdp_info_block", "kids_buy", "accordion_richtext"]);
    });

    it("keeps its own promises over any niche pack's", () => {
        for (const niche of CONTENT_PACKS) {
            const adapted = adaptKidsPack(niche);
            const words = JSON.stringify([
                adapted.trust,
                adapted.trust_bottom,
                adapted.pdp_policies,
                adapted.faq,
                adapted.faq_orders,
                adapted.story,
                adapted.tagline_i18n,
            ]);
            expect(words, niche.id).not.toMatch(
                /قبل ما تدفع|before you pay|بعد ما تشوف|after you see|افتح|افحص|inspect|بغداد|Baghdad|ساعة|hours?\b|إرجاع|return|نتصل|we call|لكل المحافظات|every governorate|مضمون|guarantee/i,
            );
            // The niche's own categories stay.
            expect(adapted.categories, niche.id).toEqual(niche.categories);
        }
        // The kids pack itself says the same words.
        expect(JSON.stringify([kidsPack.pillars, kidsPack.trust, kidsPack.faq, kidsPack.faq_orders, kidsPack.pdp_policies, kidsPack.delivery.sla_i18n])).not.toMatch(
            /قبل ما تدفع|before you pay|بعد ما تشوف|after you see|نتصل|we call|لكل المحافظات|every governorate/i,
        );
    });

    it("is one column on a wide screen, with the story, questions and contact filled", () => {
        expect(base(product, "pdp_gallery")?.look).toBe("plain");
        expect(base(product, "pdp_info_block")?.layout).toBe("calm");
        expect(base(product, "accordion_richtext")?.column).toBe(true);
        expect(base(home, "trust_strip")?.wide).toBe("row");
        // The search lands on the catalogue's cards with their own search field.
        expect(search.map((s) => s.type)).toEqual(["product_grid"]);
        expect(base(search, "product_grid")).toMatchObject({ card_style: "catalog", catalog_search: true });
        expect(base(kidsTemplate.pages.checkout_success ?? [], "product_grid")?.card_style).toBe("catalog");
        expect((kidsTemplate.pages.about ?? []).map((s) => s.type)).toEqual(["brand_story", "trust_strip"]);
        expect((kidsTemplate.pages.faq ?? []).map((s) => s.type)).toEqual(["faq_contact_split"]);
        expect((kidsTemplate.pages.contact ?? []).map((s) => s.type)).toEqual(["faq_contact_split"]);
    });

    it("ships nothing it cannot back", () => {
        const hero = base(home, "hero_menu");
        expect(hero?.image_url).toBeUndefined();
        const words = JSON.stringify([kidsPack, hero, base(home, "trust_strip")?.pills, kidsTemplate.globals.footer?.base]);
        // No safety or certification claims, no delivery hours, no reviews.
        expect(words).not.toMatch(/آمن|أمان|سلامة|safe|certif|شهادة|معتمد|مطابق|non.toxic|سام|ساعة|hours?\b|اليوم|today/i);
        // Wrap is a store setting, so no default promise names it.
        expect(JSON.stringify(kidsPack.trust)).not.toMatch(/تغليف|wrap/i);
        expect(kidsPack.testimonials).toEqual([]);
        expect(base(product, "pdp_info_block")?.show_5_star_rating).toBe(false);
    });

    it("uses complete fonts and the concept's colours", () => {
        const { typography, colors } = kidsTemplate.brand_kit;
        for (const f of [typography.display, typography.body, typography.display_ar, typography.body_ar]) {
            expect(WEIGHT_COMPLETE_FONTS.has(f ?? ""), f).toBe(true);
        }
        expect(colors.surface).toBe("#fffbf5");
        expect(colors.ink).toBe("#23201f");
        expect(colors.primary).toBe("#ff7a3d");
        expect(colors.accent).toBe("#fff0b8");
        expect(typography.display_ar).toBe("Changa");
        expect(typography.body_ar).toBe("Rubik");
    });

    it("is what a toy or kids' seller starts from", () => {
        expect(recommendedTemplateForVertical("kids")).toBe("kids");
        expect(STORE_TEMPLATES.some((t) => t.id === "kids")).toBe(true);
        expect(packIdFor(["toys"])).toBe("kids");
        for (const name of ["Kids & Baby", "ألعاب وأطفال", "toys", "بيبي"]) {
            expect(resolveContentPack(name).id, name).toBe("kids");
        }
    });

    it("seeds the starting size chart unreviewed, so it suggests nothing yet", () => {
        const cfg = buildStarterStoreConfigV2({ templateId: "kids", packId: "kids", businessName: "متجر الواحة" });
        const charts = cfg.commerce?.size_charts;
        expect(charts?.reviewed).toBe(false);
        expect(charts?.charts?.map((c) => c.kind)).toEqual(["shoes", "clothes"]);
        expect(activeSizeCharts(charts)).toEqual([]);
        // Once the merchant reviews it, a 4-year-old gets a 26 shoe.
        const reviewed = activeSizeCharts({ ...charts, reviewed: true });
        expect(suggestSize(4, reviewed, ["24", "26", "28"])?.size).toBe("26");
        // Other packs seed no chart.
        const other = buildStarterStoreConfigV2({ templateId: "kids", packId: "general", businessName: "متجر الواحة" });
        expect(other.commerce?.size_charts).toBeUndefined();
    });

    it("every section's props parse against the section's own schema", () => {
        for (const stack of [home, category, product, search]) {
            for (const s of stack) {
                const def = getSection(s.type);
                expect(def, s.type).toBeDefined();
                if (!def) continue;
                const parsed = def.schema.safeParse({ ...(def.defaultProps as object), ...s.base });
                expect(parsed.success, `${s.type}: ${parsed.error?.message ?? ""}`).toBe(true);
                expect(def.valid_on, `${s.type} on its page`).toBeDefined();
            }
        }
    });
});
