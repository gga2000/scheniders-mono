import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { getSection } from "@scheniders/sections";
import { PRODUCT_TINTS, TINT_ATTRIBUTE_KEY } from "@scheniders/sections/helpers/product-tint";
import { applyStoreTemplate } from "./index";
import { beautyTemplate } from "./beauty";
import { applyContentPack } from "./content-packs";
import { beautyPack } from "./content-packs/beauty";
import { perfumePack } from "./content-packs/perfume";
import { recommendedTemplateForVertical } from "@/lib/starter-store";

const home = beautyTemplate.pages.home ?? [];
const product = beautyTemplate.pages.product ?? [];
const base = (stack: typeof home, type: string) =>
    stack.find((s) => s.type === type)?.base as Record<string, unknown> | undefined;

describe("beauty template", () => {
    it("opens on the colour field, then the needs, then the grid on tints", () => {
        expect(home.slice(0, 3).map((s) => s.type)).toEqual(["hero_color_field", "need_tiles", "product_grid"]);
        expect(base(home, "product_grid")?.card_tint).toBe(true);
        // The tiles narrow the grid through the page's own filter, with no
        // chips or sort of the grid's own.
        expect(base(home, "product_grid")?.catalog_page_search).toBe(true);
        expect(base(home, "product_grid")?.catalog_controls).toBe(true);
        expect(base(home, "product_grid")?.catalog_toolbar).toBe(false);
    });

    it("maps every need to a value the beauty pack really defines", () => {
        const concern = beautyPack.attributes.find((a) => a.key === "concern");
        const values = new Set((concern?.options ?? []).map((o) => o.value));
        const items = base(home, "need_tiles")?.items as { attribute_key: string; attribute_value: string }[];
        expect(items.length).toBeGreaterThan(0);
        for (const it of items) {
            expect(it.attribute_key).toBe("concern");
            expect(values.has(it.attribute_value), it.attribute_value).toBe(true);
        }
    });

    it("ships nothing it cannot back", () => {
        expect(base(home, "hero_color_field")?.slides).toEqual([]);
        for (const stack of [home, product]) {
            for (const g of stack.filter((s) => s.type === "image_gallery")) {
                expect((g.base as { images: unknown[] }).images).toEqual([]);
            }
        }
        expect(base(product, "pdp_info_block")?.show_5_star_rating).toBe(false);
        // Nothing invents a review section.
        expect([...home, ...product].some((s) => s.type === "product_reviews" || s.type === "testimonials")).toBe(false);
    });

    it("draws the product page on its tint, with rings and the how-to", () => {
        expect(base(product, "pdp_gallery")?.stage_tint).toBe(true);
        expect(product.some((s) => s.type === "product_attributes" && (s.base as { layout: string }).layout === "rings")).toBe(true);
        expect(product.some((s) => s.type === "usage_steps")).toBe(true);
        expect(product.filter((s) => s.type === "product_bundles").every((s) => (s.base as { layout: string }).layout === "routine")).toBe(true);
    });

    it("seeds the tint and how-to attributes empty, never as shopper filters", () => {
        for (const pack of [beautyPack, perfumePack]) {
            const tint = pack.attributes.find((a) => a.key === TINT_ATTRIBUTE_KEY);
            expect(tint?.kind, pack.id).toBe("enum");
            expect((tint?.options ?? []).map((o) => o.value).sort()).toEqual(Object.keys(PRODUCT_TINTS).sort());
            for (const key of [TINT_ATTRIBUTE_KEY, "how_to_am", "how_to_pm"]) {
                expect(pack.attributes.find((a) => a.key === key)?.is_filterable, `${pack.id}.${key}`).toBe(false);
            }
        }
    });

    it("reads the product page from her side, in one column, with no stickers", () => {
        expect(base(product, "pdp_gallery")?.look).toBe("plain");
        expect(base(product, "pdp_info_block")?.look).toBe("plain");
        expect(base(product, "accordion_richtext")?.column).toBe(true);
        expect((base(product, "pdp_add_to_cart")?.whatsapp_label_i18n as { ar: string }).ar).toBe("اطلبي عبر واتساب");
    });

    it("tells the pack's own story on About, answers on FAQ, and has a contact page", () => {
        const types = (id: "about" | "faq" | "contact") => (beautyTemplate.pages[id] ?? []).map((x) => x.type);
        expect(types("about")).toEqual(["brand_story", "trust_strip"]);
        const story = base(beautyTemplate.pages.about ?? [], "brand_story");
        expect(story?.look).toBe("plain");
        expect(story?.paragraphs_i18n).toEqual(beautyPack.story.body_i18n);
        expect(types("faq")).toEqual(["faq_contact_split"]);
        expect(types("contact")).toEqual(["faq_contact_split"]);
        for (const id of ["about", "faq", "contact"] as const) {
            for (const section of beautyTemplate.pages[id] ?? []) {
                expect(getSection(section.type)?.schema.safeParse(section.base).success, `${id}.${section.type}`).toBe(true);
            }
        }
    });

    it("searches the same tinted catalogue, and shows its card under the thank-you note", () => {
        const search = beautyTemplate.pages.search ?? [];
        expect(search.map((x) => x.type)).toEqual(["product_grid"]);
        expect(base(search, "product_grid")).toMatchObject({ card_style: "catalog", card_tint: true, catalog_search: true, catalog_toolbar: true });
        expect(base(beautyTemplate.pages.checkout_success ?? [], "product_grid")?.card_style).toBe("catalog");
        expect((beautyTemplate.globals.header.base as { show_search: boolean }).show_search).toBe(true);
    });

    it("keeps its own grid headings in a starter store", () => {
        const cfg = applyStoreTemplate(emptyStoreConfigV2(), beautyTemplate);
        applyContentPack(cfg, beautyPack);
        const grid = (id: string) => cfg.pages.find((p) => p.page_id === id)?.sections.find((x) => x.type === "product_grid")?.base as Record<string, unknown>;
        expect((grid("home").heading_i18n as { ar: string }).ar).toBe("منتجاتنا");
        // Best sellers, not products picked to match: no pairing promised.
        expect((grid("product").heading_i18n as { ar: string }).ar).toBe("ممكن يعجبج");
        expect(grid("home").subheading_i18n).toBeUndefined();
    });

    it("speaks to her in the feminine across the pack's Arabic", () => {
        // A masculine verb beside «اطلبي» on the same screen reads as a slip.
        const arabic = JSON.stringify(beautyPack, (_k, v: unknown) => (v instanceof RegExp ? undefined : v));
        for (const masculine of ["تدفع ", "تدفع.", "افتح ", "تكدر ", "راسلنا", "تحتاج ", "شوفهم", "تواصل ويانا", "تسوّق "]) {
            expect(arabic.includes(masculine), masculine).toBe(false);
        }
    });

    it("is the recommended look for beauty stores", () => {
        expect(recommendedTemplateForVertical("beauty")).toBe("beauty");
        expect(recommendedTemplateForVertical("fashion")).toBe("soft_light");
    });
});
