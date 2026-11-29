import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { getSection } from "@scheniders/sections";
import { applyStoreTemplate } from "./index";
import { souqTemplate } from "./souq";
import { applyContentPack, resolveContentPack } from "./content-packs";
import { generalPack } from "./content-packs/general";
import { recommendedTemplateForVertical } from "@/lib/starter-store";

const home = souqTemplate.pages.home ?? [];
const find = (type: string) => home.find((s) => s.type === type);

describe("souq template", () => {
    it("opens on the search, then the categories", () => {
        expect(home[0]?.type).toBe("search_bar_live");
        expect(home[1]?.type).toBe("category_grid");
    });

    it("ships nothing it cannot back", () => {
        // The quiz waits for the merchant's own questions.
        expect((find("product_finder")?.base as { questions: unknown[] }).questions).toEqual([]);
        // The feature banner waits for a product.
        expect(find("promo_banner")?.enabled).toBe(false);
        const product = souqTemplate.pages.product ?? [];
        const warranty = product.find((s) => s.type === "accordion_richtext");
        expect((warranty?.base as { items: unknown[] }).items).toEqual([]);
        const photo = product.find((s) => s.type === "image_gallery");
        expect((photo?.base as { images: unknown[] }).images).toEqual([]);
        // No fabricated star rating on the product page.
        const info = product.find((s) => s.type === "pdp_info_block");
        expect((info?.base as { show_5_star_rating: boolean }).show_5_star_rating).toBe(false);
    });

    it("gives home, category and search the same catalogue and the cart bar", () => {
        for (const page of ["home", "category", "search"] as const) {
            const stack = souqTemplate.pages[page] ?? [];
            const grid = stack.find((s) => s.type === "product_grid")?.base as Record<string, unknown>;
            expect(grid.card_style, page).toBe("catalog");
            expect(grid.catalog_page_search, page).toBe(true);
            expect(grid.catalog_stock_chip, page).toBe(true);
            expect(stack.some((s) => s.type === "cart_bar"), page).toBe(true);
        }
    });

    it("tells the store's own story on About, then its promises", () => {
        const about = souqTemplate.pages.about ?? [];
        expect(about.map((x) => x.type)).toEqual(["search_bar_live", "brand_story", "trust_strip"]);
        const story = about[1]?.base as Record<string, unknown>;
        expect(story.look).toBe("plain");
        expect(story.eyebrow_i18n).toBeUndefined();
        expect(story.title_i18n).toEqual(generalPack.story.title_i18n);
        expect(story.paragraphs_i18n).toEqual(generalPack.story.body_i18n);
        expect(story.link_href).toBe("/products");
    });

    it("answers every question on FAQ as one quiet list in a reading column", () => {
        const faq = souqTemplate.pages.faq ?? [];
        expect(faq.map((x) => x.type)).toEqual(["search_bar_live", "faq_contact_split"]);
        const list = faq[1]?.base as Record<string, unknown>;
        expect(list.compact).toBe(true);
        expect(list.column).toBe(true);
        expect(list.items).toEqual([...generalPack.faq, ...generalPack.faq_orders]);
    });

    it("gives the footer's contact link a page of its own", () => {
        const contact = souqTemplate.pages.contact ?? [];
        expect(contact.map((x) => x.type)).toEqual(["search_bar_live", "faq_contact_split"]);
    });

    it("keeps the search and the cart in reach on every page a shopper reads", () => {
        for (const [page, stack] of Object.entries(souqTemplate.pages)) {
            if (page === "cart" || page === "checkout" || page === "checkout_success") continue;
            expect(stack?.[0]?.type, page).toBe("search_bar_live");
        }
    });

    it("seeds About, FAQ and Contact sections their schemas accept, so none renders nothing", () => {
        for (const page of ["about", "faq", "contact"] as const) {
            for (const section of souqTemplate.pages[page] ?? []) {
                const def = getSection(section.type as never);
                expect(def?.schema.safeParse(section.base).success, `${page} → ${section.type}`).toBe(true);
            }
        }
    });

    it("shows its own catalogue card under the thank-you note", () => {
        const grid = (souqTemplate.pages.checkout_success ?? []).find((x) => x.type === "product_grid");
        expect((grid?.base as { card_style?: string }).card_style).toBe("catalog");
    });

    it("draws the cart once: in the sticky search bar, not the header", () => {
        expect((souqTemplate.globals.header.base as { show_cart: boolean }).show_cart).toBe(false);
    });

    it("keeps its own catalogue headings and the empty warranty card in a starter store", () => {
        // A new store is the template with its niche's pack laid over it.
        for (const packId of ["electronics", "home_goods", "general"]) {
            const cfg = applyStoreTemplate(emptyStoreConfigV2(), souqTemplate);
            applyContentPack(cfg, resolveContentPack(packId));
            const page = (id: string) => cfg.pages.find((p) => p.page_id === id)?.sections ?? [];
            const homeGrid = page("home").find((x) => x.type === "product_grid")?.base as Record<string, unknown>;
            expect(homeGrid.heading_i18n, packId).toEqual({ ar: "كل المنتجات", en: "All products", ku: "هەموو بەرهەمەکان" });
            expect(homeGrid.subheading_i18n, packId).toBeUndefined();
            const related = page("product").find((x) => x.type === "product_grid")?.base as Record<string, unknown>;
            expect(related.heading_i18n, packId).toEqual({ ar: "ممكن يعجبك", en: "You may also like", ku: "لەوانەیە بەدڵت بێت" });
            const warranty = page("product").find((x) => x.type === "accordion_richtext")?.base as { items: unknown[] };
            expect(warranty.items, packId).toEqual([]);
        }
    });

    it("is the recommended look for electronics and general stores", () => {
        for (const v of ["electronics", "general"]) {
            expect(recommendedTemplateForVertical(v), v).toBe("souq");
        }
        expect(recommendedTemplateForVertical("fashion")).toBe("boutique");
        expect(recommendedTemplateForVertical("home_goods")).toBe("showroom");
    });
});
