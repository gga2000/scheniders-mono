import { describe, expect, it } from "vitest";
import { souqTemplate } from "./souq";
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

    it("draws the cart once: in the sticky search bar, not the header", () => {
        expect((souqTemplate.globals.header.base as { show_cart: boolean }).show_cart).toBe(false);
    });

    it("is the recommended look for electronics and general stores", () => {
        for (const v of ["electronics", "general"]) {
            expect(recommendedTemplateForVertical(v), v).toBe("souq");
        }
        expect(recommendedTemplateForVertical("fashion")).toBe("boutique");
        expect(recommendedTemplateForVertical("home_goods")).toBe("showroom");
    });
});
