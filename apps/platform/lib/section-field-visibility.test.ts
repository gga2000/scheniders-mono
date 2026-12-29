import { describe, expect, it } from "vitest";
import { isFieldRelevant } from "./section-field-visibility";

const shape = ["title_i18n", "items", "source", "category_slugs", "show_counts"];

describe("isFieldRelevant", () => {
    it("hides the hand-written list when cards come from categories", () => {
        const v = { source: "categories" };
        expect(isFieldRelevant("items", v, shape)).toBe(false);
        expect(isFieldRelevant("category_slugs", v, shape)).toBe(true);
        expect(isFieldRelevant("show_counts", v, shape)).toBe(true);
    });

    it("hides the category picker when cards are hand-written", () => {
        for (const v of [{ source: "config" }, {}]) {
            expect(isFieldRelevant("items", v, shape)).toBe(true);
            expect(isFieldRelevant("category_slugs", v, shape)).toBe(false);
        }
    });

    it("never touches objects without the switch", () => {
        expect(isFieldRelevant("items", {}, ["items", "title_i18n"])).toBe(true);
    });
});

describe("isFieldRelevant — product FAQ", () => {
    const faq = ["items", "product_faq", "contact_style", "heading_style", "compact", "layout"];

    it("hides product-FAQ-only styling on a plain FAQ", () => {
        expect(isFieldRelevant("contact_style", {}, faq)).toBe(false);
        expect(isFieldRelevant("heading_style", {}, faq)).toBe(false);
        expect(isFieldRelevant("items", {}, faq)).toBe(true);
    });

    it("keeps the heading style for the compact layout", () => {
        expect(isFieldRelevant("heading_style", { compact: true }, faq)).toBe(true);
    });

    it("hides the hand-written questions once product questions replace them", () => {
        const v = { product_faq: { items: [] } };
        expect(isFieldRelevant("items", v, faq)).toBe(false);
        expect(isFieldRelevant("contact_style", v, faq)).toBe(true);
    });
});

describe("isFieldRelevant — a shelf under products of the template's own", () => {
    const query = ["sort", "limit", "skip_shown"];

    it("offers not to repeat them only where the template asked for it", () => {
        expect(isFieldRelevant("skip_shown", { sort: "newest" }, query)).toBe(false);
        expect(isFieldRelevant("skip_shown", { sort: "newest", skip_shown: true }, query)).toBe(true);
        // Turned off, it can be turned on again.
        expect(isFieldRelevant("skip_shown", { sort: "newest", skip_shown: false }, query)).toBe(true);
    });
});

describe("isFieldRelevant — the product page", () => {
    it("offers what the bottom bar shows only while there is a bar", () => {
        const buy = ["sticky_on_mobile", "bar_shows_product"];
        expect(isFieldRelevant("bar_shows_product", { sticky_on_mobile: true }, buy)).toBe(true);
        expect(isFieldRelevant("bar_shows_product", { sticky_on_mobile: false, bar_shows_product: true }, buy)).toBe(false);
        expect(isFieldRelevant("sticky_on_mobile", {}, buy)).toBe(true);
    });

    it("asks when to warn about the stock only where the photo shows it", () => {
        const gallery = ["low_stock_threshold", "look", "letter_without_photo"];
        expect(isFieldRelevant("low_stock_threshold", {}, gallery)).toBe(true);
        expect(isFieldRelevant("low_stock_threshold", { look: "stage" }, gallery)).toBe(false);
        expect(isFieldRelevant("low_stock_threshold", { look: "stage" }, ["low_stock_threshold", "layout"])).toBe(true);
    });

    it("offers the colours' photos and the last pieces only for rows of colours and sizes", () => {
        const picker = ["layout", "show_oos", "low_stock_threshold", "colour_photos"];
        const shown = (layout: string) => picker.filter((key) => isFieldRelevant(key, { layout }, picker));
        expect(shown("axes")).toEqual(picker);
        expect(shown("buttons")).toEqual(["layout", "show_oos"]);
    });
});

describe("isFieldRelevant — an opening with the template's own scene", () => {
    const opening = ["show_scene", "light_strip", "open_headline_i18n", "image_url"];

    it("offers what only the scene has while the scene shows", () => {
        expect(isFieldRelevant("light_strip", { image_url: "" }, opening)).toBe(true);
        expect(isFieldRelevant("open_headline_i18n", { image_url: "", show_scene: true }, opening)).toBe(true);
        expect(isFieldRelevant("light_strip", { image_url: "", show_scene: false }, opening)).toBe(false);
    });

    it("leaves the scene's settings out once the merchant's own photo stands there", () => {
        const own = { image_url: "https://cdn.example/desk.jpg" };
        for (const key of ["show_scene", "light_strip", "open_headline_i18n"]) expect(isFieldRelevant(key, own, opening)).toBe(false);
        expect(isFieldRelevant("image_url", own, opening)).toBe(true);
        expect(isFieldRelevant("show_scene", { image_url: "" }, opening)).toBe(true);
    });

    it("lets the light colour the whole shop only while there is a strip to pick it on", () => {
        const desk = [...opening, "light_shop", "screen_name", "desk_parts"];
        const asked = (settings: Record<string, unknown>) => ["light_shop", "screen_name", "desk_parts"].filter((key) => isFieldRelevant(key, settings, desk));
        expect(asked({ image_url: "" })).toEqual(["light_shop", "screen_name", "desk_parts"]);
        expect(asked({ image_url: "", light_strip: false })).toEqual(["screen_name", "desk_parts"]);
        expect(asked({ image_url: "", show_scene: false })).toEqual([]);
        expect(asked({ image_url: "https://cdn.example/desk.jpg" })).toEqual([]);
    });

    it("asks which products hang on the fridge's door only while there is a door for them", () => {
        const kitchen = [...opening, "door_photos", "product_ids"];
        const asked = (settings: Record<string, unknown>) => ["door_photos", "product_ids"].filter((key) => isFieldRelevant(key, settings, kitchen));
        expect(asked({ image_url: "" })).toEqual(["door_photos", "product_ids"]);
        expect(asked({ image_url: "", door_photos: false })).toEqual(["door_photos"]);
        expect(asked({ image_url: "", show_scene: false })).toEqual([]);
        expect(asked({ image_url: "https://cdn.example/kitchen.jpg" })).toEqual([]);
        // The other looks' product lists have nothing to do with a door.
        expect(isFieldRelevant("product_ids", { image_url: "https://cdn.example/kitchen.jpg" }, ["product_ids", "image_url"])).toBe(true);
    });
});

describe("isFieldRelevant — layout and bar switches", () => {
    it("hides the photo shade when the photo sits beside the words", () => {
        const about = ["layout", "overlay_opacity", "bg_image_url"];
        expect(isFieldRelevant("overlay_opacity", { layout: "split" }, about)).toBe(false);
        expect(isFieldRelevant("overlay_opacity", {}, about)).toBe(true);
    });

    it("hides catalogue search and page size while the catalogue bar is off", () => {
        const grid = ["catalog_controls", "catalog_search", "catalog_page_size"];
        expect(isFieldRelevant("catalog_search", {}, grid)).toBe(false);
        expect(isFieldRelevant("catalog_page_size", { catalog_controls: false }, grid)).toBe(false);
        expect(isFieldRelevant("catalog_search", { catalog_controls: true }, grid)).toBe(true);
    });

    it("offers the see-through header only where it is on already", () => {
        const header = ["layout", "surface", "overlay_cart"];
        expect(isFieldRelevant("surface", {}, header)).toBe(false);
        expect(isFieldRelevant("overlay_cart", { surface: "solid" }, header)).toBe(false);
        expect(isFieldRelevant("surface", { surface: "overlay" }, header)).toBe(true);
        expect(isFieldRelevant("overlay_cart", { surface: "overlay" }, header)).toBe(true);
    });

    it("hides the category-links limit while the links are off", () => {
        const grid = ["show_category_links", "category_links_limit"];
        expect(isFieldRelevant("category_links_limit", {}, grid)).toBe(false);
        expect(isFieldRelevant("category_links_limit", { show_category_links: true }, grid)).toBe(true);
    });

    it("hides the photo shape and focus while the hero has no photo", () => {
        const hero = ["bg_image_url", "media_ratio", "focal_x", "focal_y"];
        expect(isFieldRelevant("media_ratio", {}, hero)).toBe(false);
        expect(isFieldRelevant("focal_x", { bg_image_url: "  " }, hero)).toBe(false);
        expect(isFieldRelevant("focal_y", { bg_image_url: "https://x/y.jpg" }, hero)).toBe(true);
    });
});

describe("isFieldRelevant — device_stage", () => {
    it("asks how many devices only while none are picked by hand", () => {
        const stage = ["headline_i18n", "product_ids", "slide_count"];
        expect(isFieldRelevant("slide_count", { product_ids: [] }, stage)).toBe(true);
        expect(isFieldRelevant("slide_count", { product_ids: ["p1"] }, stage)).toBe(false);
    });
});

describe("isFieldRelevant — a store wearing a look", () => {
    const grid = ["look_id", "card_style", "card_tint", "show_stars", "eyebrow_i18n", "layout", "catalog_controls", "catalog_stock_chip", "low_stock_threshold", "heading_i18n"];
    const header = ["look_id", "wordmark_style", "badge_i18n", "layout", "nav_links"];
    const footer = ["look_id", "links_heading_i18n", "layout", "logo_image_url", "show_cod_badge", "columns"];
    const shown = (keys: string[], v: Record<string, unknown>) => keys.filter((key) => isFieldRelevant(key, v, keys));

    it("leaves out what the look draws its own way", () => {
        expect(shown(grid, { look_id: "t2_volt" })).toEqual(["layout", "catalog_controls", "low_stock_threshold", "heading_i18n"]);
        expect(shown(header, { look_id: "t2_volt", layout: "bento" })).toEqual(["nav_links"]);
        expect(shown(footer, { look_id: "t2_volt" })).toEqual(["logo_image_url", "show_cod_badge", "columns"]);
    });

    it("goes by the look: one never says how few are left, another prints no payment badge", () => {
        expect(shown(grid, { look_id: "t1_boxes" })).toContain("low_stock_threshold");
        expect(shown(grid, { look_id: "t4_siniya" })).not.toContain("low_stock_threshold");
        expect(shown(footer, { look_id: "t4_dar" })).toEqual(["columns"]);
    });

    it("keeps the stars for the small row, which draws its own cards", () => {
        expect(shown(grid, { look_id: "t2_volt", layout: "row" })).toContain("show_stars");
    });

    it("keeps every setting of a store without a look", () => {
        for (const v of [{}, { look_id: undefined }, { look_id: "" }]) {
            expect(shown(grid, { ...v, catalog_controls: true })).toEqual(grid.slice(1));
            expect(shown(header, v)).toEqual(header.slice(1));
            expect(shown(footer, v)).toEqual(footer.slice(1));
        }
    });

    it("hides the parts of the catalogue bar while the bar is off", () => {
        expect(shown(grid, {})).not.toContain("catalog_stock_chip");
        expect(shown(grid, { catalog_controls: true })).toContain("catalog_stock_chip");
    });
});
