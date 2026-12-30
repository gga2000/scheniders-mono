// =====================================================================
// Store template — Outfit («طقم»)
// =====================================================================
// For clothing shops: the shop opens as an outfit the shopper dresses.
// Three strips (top, bottom, shoes) swipe on their own until the pieces
// line up into one body, with one total and one button for the lot. The
// idea carries on: departments as photos with their names as posters, a
// grid whose tiles touch and add from the card, one campaign photo, and the
// builder again on the product page, opened on the piece being viewed.
//
// Two pinks, burgundy, and tomato for the large words and the button.
// Rubik at its heaviest, as wide as the box it stands in. No rounded
// corner.
//
// Honesty: strips, sizes, colours and totals come from the shop's own
// products; the worn outfit lists pieces only once the merchant names
// them; the only promises are the two in the top bar and the footer.
// =====================================================================

import type { StoreTemplate } from "../types";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { packShelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import { NO_WORDS, PLAIN_TRUST, calmOrders, isClothes, plainPack, withoutStrips } from "./shared";

const ID = "t1_outfit";
const SCENE =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_outfit/campaign.webp";
/** Two hands folding a shirt, on the page that says who the shop is. */
const ABOUT =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_outfit/about.webp";

const s = makeSectionFactory(ID);
const look = { look_id: ID };

/** The plain pack with one department for each strip of the outfit, and a
 *  clothing shop's words. */
const adaptPack = (trade: ContentPack): ContentPack => {
    const plain = plainPack(trade);
    if (!isClothes(trade)) return plain;
    const { hero, tagline_i18n, story, faq } = plainPack(fashionPack);
    return {
        ...plain,
        ...packShelves([
            ["tops", "قمصان وجاكيتات", "Shirts and jackets", "کراس و چاکەت"],
            ["bottoms", "بناطيل وتنانير", "Trousers and skirts", "پانتۆڵ و تەنوورە"],
            ["shoes", "أحذية", "Shoes", "پێڵاو"],
            ["accessories", "إكسسوارات", "Accessories", "ئێکسسوارات"],
            ["occasion", "للمناسبات", "For occasions", "بۆ بۆنەکان"],
        ]),
        hero,
        tagline_i18n,
        story,
        faq,
    };
};

const pack = adaptPack(fashionPack);
const commerce = calmOrders(commercePages(s, { lookId: ID, trust: PLAIN_TRUST }), look);
const story = storyPages(s, pack, { photo: ABOUT });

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

/** Payment, delivery and returns, answered beside the price. The bar has the
 *  WhatsApp button, so the pack's fourth, asking for help, is left out. */
const beside = pack.pdp_policies.slice(0, 3);

const catalogue = (overrides: Record<string, unknown> = {}) =>
    grid({
        query: { sort: "newest", limit: 48, sold_out_last: true },
        catalog_controls: true,
        catalog_page_size: 16,
        subheading_i18n: NO_WORDS,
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
    adaptPack,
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
            display: "Rubik",
            body: "Rubik",
            display_ar: "Rubik",
            body_ar: "Rubik",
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
                query: { sort: "newest", limit: 10, sold_out_last: true },
                heading_i18n: { ar: "قطعة قطعة", en: "Piece by piece", ku: "پارچە بە پارچە" },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف كل القطع", en: "See every piece", ku: "هەموو پارچەکان ببینە" },
            }),
            // The bar under the grid already leads to every piece.
            s("outfit_scene", { image_url: SCENE, focus_x: 17, link_label_i18n: undefined }),
        ],
        category: [catalogue()],
        product: [
            s("piece_stage", { scene: "outfit", items: beside }),
            // The same builder, opened on this piece: the rest of its outfit.
            s("outfit_builder", {
                heading_i18n: { ar: "كمّل الطقم وياها", en: "Finish the outfit", ku: "جلەکەی لەگەڵ تەواو بکە" },
            }),
        ],
        ...commerce,
        cart: withoutStrips(commerce.cart),
        checkout: withoutStrips(commerce.checkout),
        search: [catalogue({ catalog_search: true })],
        ...story,
        about: withoutStrips(story.about),
    },
};

export const outfitTemplates: StoreTemplate[] = [outfit];
