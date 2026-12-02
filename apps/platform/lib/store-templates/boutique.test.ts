import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { getSection } from "@scheniders/sections";
import { applyStoreTemplate } from "./index";
import { boutiqueTemplate } from "./boutique";
import { applyContentPack } from "./content-packs";
import { fashionPack } from "./content-packs/fashion";
import { recommendedTemplateForVertical } from "@/lib/starter-store";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";

const home = boutiqueTemplate.pages.home ?? [];
const category = boutiqueTemplate.pages.category ?? [];
const product = boutiqueTemplate.pages.product ?? [];
const base = (stack: typeof home, type: string) =>
    stack.find((s) => s.type === type)?.base as Record<string, unknown> | undefined;

describe("boutique template", () => {
    it("opens on the stories, then the departments, then the new pieces as editorial cards", () => {
        expect(home[0]?.type).toBe("hero_stories");
        expect(home.map((s) => s.type)).toEqual(
            expect.arrayContaining(["category_grid", "product_grid", "shop_the_look"]),
        );
        const grid = base(home, "product_grid");
        expect(grid?.card_style).toBe("editorial");
        expect(grid?.card_stagger).toBe(true);
        // The department page is the full catalogue, unstaggered so a
        // filtered grid never loses its rhythm.
        const catalogue = base(category, "product_grid");
        expect(catalogue?.card_style).toBe("editorial");
        expect(catalogue?.catalog_controls).toBe(true);
        expect(catalogue?.card_stagger).toBeUndefined();
    });

    it("ships nothing it cannot back", () => {
        expect(base(home, "hero_stories")?.slides).toEqual([]);
        for (const stack of [home, product]) {
            for (const look of stack.filter((s) => s.type === "shop_the_look")) {
                expect((look.base as { hotspots: unknown[] }).hotspots).toEqual([]);
                expect((look.base as { image_url: string }).image_url).toBe("");
            }
        }
        expect(base(product, "pdp_info_block")?.show_5_star_rating).toBe(false);
        expect([...home, ...product].some((s) => s.type === "product_reviews" || s.type === "testimonials")).toBe(false);
        expect([...home, ...product].some((s) => s.type === "countdown_card" || s.type === "countdown_announcement")).toBe(false);
    });

    it("picks colour and size on the product page, with the size guide under them", () => {
        const types = product.map((s) => s.type);
        expect(base(product, "pdp_variants")?.layout).toBe("axes");
        const guideAt = product.findIndex(
            (s) => s.type === "product_attributes" && (s.base as { layout: string }).layout === "table_folded",
        );
        expect((product[guideAt]?.base as { attribute_keys: string[] }).attribute_keys).toContain("size_chart");
        expect(types.indexOf("pdp_variants")).toBeLessThan(guideAt);
        expect(base(product, "pdp_add_to_cart")?.sticky_on_mobile).toBe(true);
    });

    it("reads only attributes the fashion pack defines, and seeds the size guide empty", () => {
        const keys = new Set(fashionPack.attributes.map((a) => a.key));
        for (const s of product.filter((x) => x.type === "product_attributes")) {
            for (const key of (s.base as { attribute_keys: string[] }).attribute_keys) {
                expect(keys.has(key), key).toBe(true);
            }
        }
        for (const key of ["size_chart", "model_wears"]) {
            const attr = fashionPack.attributes.find((a) => a.key === key);
            expect(attr?.kind, key).toBe("text");
            expect(attr?.is_filterable, key).toBe(false);
        }
    });

    it("every section's props parse against the section's own schema", () => {
        for (const stack of Object.values(boutiqueTemplate.pages)) {
            for (const s of stack ?? []) {
                const def = getSection(s.type);
                expect(def, s.type).toBeDefined();
                if (!def) continue;
                const parsed = def.schema.safeParse({ ...(def.defaultProps as object), ...s.base });
                expect(parsed.success, `${s.type}: ${parsed.error?.message ?? ""}`).toBe(true);
            }
        }
    });

    it("opens a department on its own title, then its pieces", () => {
        expect(category.map((s) => s.type)).toEqual(["product_grid"]);
        expect(base(category, "product_grid")?.heading_i18n).toBeUndefined();
    });

    it("reads the product page in one calm column, and the button says what it does", () => {
        expect(base(product, "pdp_gallery")?.look).toBe("plain");
        expect(base(product, "pdp_info_block")?.look).toBe("plain");
        expect(base(product, "accordion_richtext")?.column).toBe(true);
        // It adds the piece to the bag; «اطلب هسه» read as an order placed.
        expect((base(product, "pdp_add_to_cart")?.primary_label_i18n as { ar: string }).ar).toBe("أضف للسلة");
        // Best sellers, not pieces picked to match: no pairing promised.
        expect((base(product, "product_grid")?.heading_i18n as { ar: string }).ar).toBe("ممكن يعجبك");
        // Fabric and fit sit in the same quiet block as the size guide.
        const blocks = product.filter((s) => s.type === "product_attributes").map((s) => (s.base as { layout: string }).layout);
        expect(blocks).toEqual(["table_folded", "table_folded"]);
    });

    it("tells the pack's own story on About, answers on FAQ, and has a contact page", () => {
        const types = (id: "about" | "faq" | "contact") => (boutiqueTemplate.pages[id] ?? []).map((x) => x.type);
        expect(types("about")).toEqual(["brand_story", "trust_strip"]);
        const story = base(boutiqueTemplate.pages.about ?? [], "brand_story");
        expect(story?.look).toBe("plain");
        expect(story?.paragraphs_i18n).toEqual(fashionPack.story.body_i18n);
        expect(types("faq")).toEqual(["faq_contact_split"]);
        expect(types("contact")).toEqual(["faq_contact_split"]);
    });

    it("searches the same editorial catalogue, and shows its card under the thank-you note", () => {
        const search = boutiqueTemplate.pages.search ?? [];
        expect(search.map((x) => x.type)).toEqual(["product_grid"]);
        expect(base(search, "product_grid")).toMatchObject({ card_style: "editorial", catalog_controls: true, catalog_search: true });
        expect(base(boutiqueTemplate.pages.checkout_success ?? [], "product_grid")?.card_style).toBe("editorial");
        expect((boutiqueTemplate.globals.header.base as { show_search: boolean }).show_search).toBe(true);
    });

    it("keeps its own grid headings in a starter store", () => {
        const cfg = applyStoreTemplate(emptyStoreConfigV2(), boutiqueTemplate);
        applyContentPack(cfg, fashionPack);
        const grid = (id: string) =>
            cfg.pages.find((p) => p.page_id === id)?.sections.find((x) => x.type === "product_grid")?.base as Record<string, unknown>;
        // «وصل جديد» is the newest pieces: "best sellers" over them was untrue.
        expect((grid("home").heading_i18n as { ar: string }).ar).toBe("وصل جديد");
        expect(grid("home").eyebrow_i18n).toBeUndefined();
        expect(grid("home").subheading_i18n).toBeUndefined();
        expect((grid("product").heading_i18n as { ar: string }).ar).toBe("ممكن يعجبك");
    });

    it("uses fonts that serve every weight", () => {
        const t = boutiqueTemplate.brand_kit.typography;
        for (const f of [t.display, t.body, t.display_ar, t.body_ar]) {
            expect(f !== undefined && WEIGHT_COMPLETE_FONTS.has(f), f).toBe(true);
        }
    });

    it("is the recommended look for clothing stores", () => {
        expect(recommendedTemplateForVertical("fashion")).toBe("boutique");
    });
});
