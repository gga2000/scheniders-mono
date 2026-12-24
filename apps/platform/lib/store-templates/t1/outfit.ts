// =====================================================================
// Store template — Outfit («طقم»)
// =====================================================================
// For clothing shops: the shop opens as an outfit the shopper dresses.
// Three strips (top, bottom, shoes) swipe on their own until the pieces
// line up into one body, with one total and one button for the lot. The
// idea carries on: departments as big words with a column of plates, a
// grid whose photos touch, one photo of an outfit worn, and the builder
// again on the product page, opened on the piece being viewed.
//
// One pink field, burgundy for words and actions, one tomato square.
// Readex Pro, very large and light against small and medium. No rounded
// corner, no shadow.
//
// Honesty: strips, sizes, colours and totals come from the shop's own
// products; the worn outfit lists pieces only once the merchant names
// them; the only promises are the two in the top bar and the footer.
// =====================================================================

import type { SectionInstance } from "@scheniders/shared";
import type { StoreTemplate } from "../types";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { PLAIN_TRUST, calmOrders, plainPack } from "./shared";

const ID = "t1_outfit";
const SCENE =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_outfit/scene.webp";

const s = makeSectionFactory(ID);
const look = { look_id: ID };
const pack = plainPack(fashionPack);
const commerce = calmOrders(commercePages(s, { lookId: ID, trust: PLAIN_TRUST }));
const story = storyPages(s, pack);

// No promise strip on any page: cash on delivery and every governorate
// already stand in the top bar and the footer.
const withoutPromises = (page: SectionInstance[] = []) => page.filter((x) => x.type !== "trust_strip");

function grid(overrides: Record<string, unknown>) {
    return s("product_grid", {
        ...look,
        // The look draws the card; the style keeps the template's own
        // headings when the trade's words are laid over it.
        card_style: "editorial",
        mode: "auto",
        query: { sort: "newest", limit: 8, sold_out_last: true },
        heading_i18n: undefined,
        low_stock_threshold: 3,
        ...overrides,
    });
}

const catalogue = (overrides: Record<string, unknown> = {}) =>
    grid({
        query: { sort: "newest", limit: 48, sold_out_last: true },
        catalog_controls: true,
        catalog_page_size: 16,
        ...overrides,
    });

const outfit: StoreTemplate = {
    id: ID,
    version: 1,
    name_i18n: { en: "Outfit", ar: "طقم" },
    description_i18n: {
        en: "For clothing shops: the shopper swipes a top, a bottom and shoes until they make one outfit, picks a size for each and adds them together.",
        ar: "لمحلات الملابس: الزبون يسحب القطعة الفوق والجوّه والحذاء حتى يصير طقم، يختار مقاس كل قطعة ويضيفهم سوا.",
    },
    adaptPack: plainPack,
    brand_kit: {
        colors: {
            primary: "#6d0f2c",
            secondary: "#6d0f2c",
            accent: "#d92b14",
            surface: "#f0c4c6",
            surface_alt: "#f7dcdc",
            ink: "#6d0f2c",
            success: "#6d0f2c",
            danger: "#a3170a",
        },
        typography: {
            display: "Bricolage Grotesque",
            body: "Bricolage Grotesque",
            display_ar: "Readex Pro",
            body_ar: "Readex Pro",
            scale: "comfortable",
        },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { ...look, wordmark_style: "plain", show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { ...look, tagline_i18n: pack.tagline_i18n }),
    },
    pages: {
        home: [
            s("outfit_builder"),
            s("category_lines", { show_count: false }),
            grid({
                heading_i18n: { ar: "قطعة قطعة", en: "Piece by piece", ku: "پارچە بە پارچە" },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف كل القطع", en: "See every piece", ku: "هەموو پارچەکان ببینە" },
            }),
            s("outfit_scene", { image_url: SCENE }),
        ],
        category: [catalogue()],
        product: [
            s("pdp_gallery", {
                layout: "carousel",
                show_zoom: true,
                show_thumbnails: true,
                aspect: "square",
                stage_tint: false,
                look: "plain",
            }),
            s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false, look: "plain" }),
            s("pdp_variants", { layout: "axes", low_stock_threshold: 3 }),
            s("product_attributes", {
                layout: "table_folded",
                attribute_keys: ["size_chart", "model_wears"],
                heading_i18n: { ar: "دليل المقاسات", en: "Size guide", ku: "ڕێبەری قەبارە" },
                start_collapsed: true,
            }),
            s("pdp_add_to_cart", {
                primary_label_i18n: { ar: "أضف للسلة", en: "Add to bag", ku: "بخە ناو سەبەتە" },
                show_quantity_picker: false,
                sticky_on_mobile: true,
            }),
            s("piece_words"),
            s("product_attributes", {
                layout: "table_folded",
                attribute_keys: ["material", "fit", "season"],
                heading_i18n: { ar: "القماش والقصّة", en: "Fabric and fit", ku: "قوماش و بڕین" },
                start_collapsed: false,
            }),
            s("accordion_richtext", {
                layout: "quiet",
                heading_i18n: undefined,
                column: true,
                items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
            }),
            // The same builder, opened on this piece: the rest of its outfit.
            s("outfit_builder", {
                heading_i18n: { ar: "كمّل الطقم وياها", en: "Finish the outfit around it", ku: "جلەکەی لەگەڵ تەواو بکە" },
            }),
        ],
        ...commerce,
        cart: withoutPromises(commerce.cart),
        checkout: withoutPromises(commerce.checkout),
        search: [catalogue({ catalog_search: true })],
        ...story,
        about: withoutPromises(story.about),
    },
};

export const outfitTemplates: StoreTemplate[] = [outfit];
