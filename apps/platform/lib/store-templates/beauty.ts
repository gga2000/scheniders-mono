// =====================================================================
// Store template — Beauty («بيوتي»)
// =====================================================================
// For skincare, makeup, hair care and perfume. A soft, colourful store
// where every product floats on its own colour: the hero swipes from
// product to product and the whole field changes colour with it; the
// shopper starts from what she needs («ترطيب», «إشراق», «حماية») and the
// grid narrows in place; a routine can go into the cart as one bundle;
// the product page shows what it does, what is inside and how to use it,
// morning and night.
//
// Warm white page, six soft product tints as backgrounds only, one rose
// for every action, Readex Pro throughout, 28 px corners. Feminine
// wording by default («اطلبي», «أضيفي»); every label is an editable prop.
//
// Honesty: the hero shows the merchant's own products with their real
// prices; a need tile with no product behind it is not drawn; the routine
// renders nothing until the merchant sets up a real bundle, and its
// saving shows only when every step is chosen; ingredient rings, the
// how-to and the texture photo render nothing until the merchant writes
// real values; no reviews, no "original 100%" seal, no health claim.
// =====================================================================

import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory, storyPages } from "./common";
import { beautyPack } from "./content-packs/beauty";
import { trustIcon } from "./content-packs";

export const BEAUTY_ID = "beauty";

const s = makeSectionFactory(BEAUTY_ID);
const pack = beautyPack;

/** The needs a beauty shopper starts from, each mapped to a value of the
 *  beauty pack's own `concern` attribute. A tile whose value no product
 *  carries yet is left out, and with none left the tiles fall back to the
 *  store's categories. */
const NEEDS = [
    {
        label_i18n: { ar: "ترطيب", en: "Hydration", ku: "شێدار" },
        sub_i18n: { ar: "للبشرة الجافة", en: "For dry skin", ku: "بۆ پێستی وشک" },
        icon: "water_drop",
        tint: "sky" as const,
        attribute_key: "concern",
        attribute_value: "hydration",
    },
    {
        label_i18n: { ar: "إشراق", en: "Glow", ku: "درەوشانەوە" },
        sub_i18n: { ar: "لون موحّد", en: "Even tone", ku: "ڕەنگی یەکسان" },
        icon: "auto_awesome",
        tint: "butter" as const,
        attribute_key: "concern",
        attribute_value: "brightening",
    },
    {
        label_i18n: { ar: "حماية", en: "Protection", ku: "پاراستن" },
        sub_i18n: { ar: "من الشمس", en: "From the sun", ku: "لە خۆر" },
        icon: "sunny",
        tint: "peach" as const,
        attribute_key: "concern",
        attribute_value: "sun",
    },
    {
        label_i18n: { ar: "حب الشباب", en: "Breakouts", ku: "زیپکە" },
        sub_i18n: { ar: "للبشرة الدهنية", en: "For oily skin", ku: "بۆ پێستی چەور" },
        icon: "spa",
        tint: "sage" as const,
        attribute_key: "concern",
        attribute_value: "acne",
    },
];

const OUR_PRODUCTS = { ar: "منتجاتنا", en: "Our products", ku: "بەرهەمەکانمان" };

/** The catalogue on tints: every browsing page shares it, and the need
 *  tiles above it narrow it in place. */
function tintedGrid(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        query: { sort: "bestsellers", limit: 24, sold_out_last: true },
        card_style: "catalog",
        card_tint: true,
        heading_i18n: OUR_PRODUCTS,
        // The catalogue's filtering without its chips and sort: the need
        // tiles above are the only filter a beauty shopper sees.
        catalog_controls: true,
        catalog_toolbar: false,
        catalog_page_search: true,
        catalog_page_size: 12,
        low_stock_threshold: 3,
        ...overrides,
    });
}

const needTiles = () =>
    s("need_tiles", {
        heading_i18n: { ar: "شنو تحتاجين؟", en: "What do you need?", ku: "پێویستت بە چییە؟" },
        items: NEEDS,
        fallback_limit: 4,
    });

/** The routine as one bundle: the merchant's first bundle that is ready
 *  to buy, step by step. Nothing renders until there is one. */
const routine = () =>
    s("product_bundles", {
        layout: "routine",
        heading_i18n: { ar: "روتينك بخطوة وحدة", en: "Your routine in one tap", ku: "ڕۆتینەکەت بە یەک کرتە" },
    });

function buildBeauty(): StoreTemplate {
    return {
        id: BEAUTY_ID,
        version: 1,
        name_i18n: { en: "Beauty", ar: "بيوتي" },
        description_i18n: {
            en: "For skincare, makeup and perfume: each product on its own soft colour, shop by need, routines as one bundle, and a product page that shows what is inside and how to use it.",
            ar: "للعناية والمكياج والعطور: كل منتج على لونه الهادئ، تسوّق حسب الحاجة، الروتين كباقة وحدة، وصفحة منتج توضّح شنو بداخله وشلون ينستخدم.",
        },
        brand_kit: {
            colors: {
                primary: "#b4375a",
                secondary: "#2b1f23",
                accent: "#f7d0d8",
                surface: "#fffcfa",
                surface_alt: "#ffffff",
                ink: "#2b1f23",
                success: "#2f6b4f",
                danger: "#b4232a",
            },
            typography: {
                display: "Readex Pro",
                body: "Readex Pro",
                display_ar: "Readex Pro",
                body_ar: "Readex Pro",
                scale: "comfortable",
            },
            shape: { radius: "pill", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
            motion: { enabled: true, speed: "normal" },
            voice: { formality: "casual" },
        },
        globals: {
            // The search opens her own search page: the tinted catalogue with
            // its field (an icon on a wide screen, a row in the phone menu).
            header: s("site_header", {
                layout: "floating_pill",
                wordmark_style: "plain",
                show_search: true,
                show_cart: true,
                sticky: true,
            }),
            footer: s("site_footer", {
                layout: "info_panel",
                ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}),
            }),
        },
        pages: {
            home: [
                // The merchant's own products, each on its colour. Picks
                // the featured slides once the merchant chooses them; until
                // then the first in-stock products with a photo.
                s("hero_color_field", {
                    slides: [],
                    cta_label_i18n: { ar: "شوفي المنتج", en: "See the product", ku: "بەرهەمەکە ببینە" },
                    show_price: true,
                }),
                needTiles(),
                tintedGrid(),
                // One editorial photo, once the merchant adds it.
                s("image_gallery", {
                    heading_i18n: undefined,
                    layout: "carousel",
                    single_wide: true,
                    align: "reading",
                    images: [],
                }),
                routine(),
                // One row in the catalogue's width on a wide screen.
                s("trust_strip", {
                    style: "soft",
                    wide: "row",
                    pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
                }),
            ],
            // A shelf she picked opens on its own title, then its products.
            // Need tiles above it would sit over the page's title.
            category: [tintedGrid({ heading_i18n: undefined })],
            product: [
                // The calm product header: the photo on its tint in the buy
                // column, the name, price, saving and stock under it, read
                // from the reader's side, with no stickers on the photo.
                s("pdp_gallery", {
                    layout: "stacked",
                    show_zoom: true,
                    show_thumbnails: true,
                    aspect: "square",
                    stage_tint: true,
                    look: "plain",
                }),
                s("pdp_info_block", { show_stock_urgency: true, show_5_star_rating: false, show_sku: false, look: "plain" }),
                s("pdp_variants", { layout: "buttons" }),
                // The buy bar: pinned to the bottom of a phone as she scrolls.
                s("pdp_add_to_cart", {
                    primary_label_i18n: { ar: "أضيفي للسلة", en: "Add to bag", ku: "بخە ناو سەبەتە" },
                    whatsapp_label_i18n: { ar: "اطلبي عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
                    show_quantity_picker: true,
                    sticky_on_mobile: true,
                }),
                // What it does: who and what it is for, from the merchant's
                // own values (the beauty pack's keys, then the perfume
                // pack's); a key the product has no value for is skipped.
                s("product_attributes", {
                    layout: "tiles",
                    attribute_keys: ["concern", "skin_type", "scent_family", "occasion", "gender"],
                    heading_i18n: { ar: "شنو يسوي", en: "What it does", ku: "چی دەکات" },
                }),
                // What is inside: a percentage attribute fills a ring. No
                // percentages are seeded, so a new store shows none.
                s("product_attributes", {
                    layout: "rings",
                    heading_i18n: { ar: "شنو بداخله", en: "What is inside", ku: "چی تێدایە" },
                }),
                s("usage_steps", {
                    heading_i18n: { ar: "شلون تستخدمينه", en: "How to use it", ku: "چۆن بەکاری بهێنیت" },
                }),
                // The texture photo, once the merchant adds it.
                s("image_gallery", {
                    heading_i18n: undefined,
                    layout: "carousel",
                    single_wide: true,
                    align: "reading",
                    images: [],
                }),
                // The store's best sellers, not products picked to go with
                // this one, so the title promises no pairing.
                s("product_grid", {
                    mode: "auto",
                    query: { sort: "bestsellers", limit: 2, exclude_out_of_stock: true },
                    card_style: "catalog",
                    card_tint: true,
                    heading_i18n: { ar: "ممكن يعجبج", en: "You may also like", ku: "لەوانەیە بەدڵت بێت" },
                }),
                routine(),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    column: true,
                    items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
                }),
            ],
            // The shared commerce pages, with Beauty's own card under the
            // thank-you note.
            ...commercePages(s, { productCardStyle: "catalog" }),
            // Her search lands on the same tinted catalogue, with its own
            // field (filled from `?q=`), its count, sort and shelves.
            search: [
                tintedGrid({
                    heading_i18n: undefined,
                    catalog_toolbar: true,
                    catalog_search: true,
                    catalog_page_search: false,
                }),
            ],
            // The pack's own story in one calm column with a way back to the
            // products, every question as one quiet list, and a contact page
            // for the footer's «تواصل معنا».
            ...storyPages(s, pack),
        },
    };
}

export const beautyTemplate: StoreTemplate = buildBeauty();
