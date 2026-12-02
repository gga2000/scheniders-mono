// =====================================================================
// Store template — Souq («سوق»)
// =====================================================================
// For a shop with many products: electronics, accessories, home goods,
// a general store. Built for finding the right thing fast. The search is
// the first thing on the page and stays on top with the cart beside it;
// one row of chips («الكل», «متوفر هسه», the categories) narrows the grid
// in place; every card carries the key spec, the price and an add button
// that turns into a stepper, so several products go into one order
// without leaving the list. A bar at the bottom shows the cart once it
// holds something.
//
// Cool light grey page, white cards with hairline edges, one bright blue
// for every action, IBM Plex Sans Arabic throughout.
//
// Honesty: the quiz ships with no questions and renders nothing until the
// merchant writes them against their own attributes; the feature banner
// ships switched off until the merchant points it at a product; the
// warranty card, the in-use photo and "ordered with it" render nothing
// until there is real content; stock words come from real stock.
// =====================================================================

import type { SectionInstance } from "@scheniders/shared";
import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory, storyPages } from "./common";
import { generalPack } from "./content-packs/general";
import { trustIcon } from "./content-packs";

export const SOUQ_ID = "souq";

const s = makeSectionFactory(SOUQ_ID);
const pack = generalPack;

const ALL_PRODUCTS = { ar: "كل المنتجات", en: "All products", ku: "هەموو بەرهەمەکان" };

/** The catalogue grid every browsing page shares: Souq cards, the chip
 *  rail under the search bar, and the search text from that bar. */
function catalogGrid(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        query: { sort: "newest", limit: 24, sold_out_last: true },
        card_style: "catalog",
        heading_i18n: ALL_PRODUCTS,
        catalog_controls: true,
        catalog_page_search: true,
        catalog_stock_chip: true,
        catalog_sticky_rail: true,
        catalog_page_size: 12,
        low_stock_threshold: 3,
        ...overrides,
    });
}

/** The sticky search with the cart beside it. */
const searchBar = () => s("search_bar_live", { show_cart: true, sticky: true });

/** The header draws no cart (the search bar does), so every page a shopper
 *  browses or reads opens on the bar; cart and checkout keep their flow. */
const withSearch = (stack: SectionInstance[] | undefined) => [searchBar(), ...(stack ?? [])];

function buildSouq(): StoreTemplate {
    const story = storyPages(s, pack);
    const commerce = commercePages(s, { productCardStyle: "catalog" });
    return {
        id: SOUQ_ID,
        version: 1,
        name_i18n: { en: "Souq", ar: "سوق" },
        description_i18n: {
            en: "For shops with many products: search first, one-tap filters, cards with the key spec and an add button, and one cart for the whole order.",
            ar: "للمحلات اللي عدها هواية منتجات: البحث أول شي، فلاتر بلمسة، كروت بيها أهم مواصفة وزر إضافة، وسلة وحدة للطلب كله.",
        },
        brand_kit: {
            colors: {
                primary: "#1f5bff",
                secondary: "#0e1420",
                accent: "#e6edff",
                surface: "#f0f3f8",
                surface_alt: "#ffffff",
                ink: "#0e1420",
                success: "#14804a",
                danger: "#b54708",
            },
            typography: {
                display: "DM Sans",
                body: "DM Sans",
                display_ar: "IBM Plex Sans Arabic",
                body_ar: "IBM Plex Sans Arabic",
                scale: "compact",
            },
            shape: { radius: "round", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
            motion: { enabled: true, speed: "snappy" },
            voice: { formality: "casual" },
        },
        globals: {
            // The store name line. Search and cart live in the sticky bar
            // under it, so the header does not draw a second cart.
            header: s("site_header", {
                wordmark_style: "plain",
                show_search: false,
                show_cart: false,
                sticky: false,
            }),
            footer: s("site_footer", { layout: "info_panel" }),
        },
        pages: {
            home: [
                searchBar(),
                s("category_grid", { heading_i18n: undefined, layout: "tiles", columns: 4, limit: 12 }),
                // Off until the merchant points it at a product: a banner
                // that advertises nothing in particular is noise.
                {
                    ...s("promo_banner", {
                        heading_i18n: pack.hero.headline_i18n,
                        body_i18n: pack.hero.sub_i18n,
                        cta_label_i18n: pack.hero.cta_label_i18n,
                        cta_href: "/products",
                        bg: "butter",
                    }),
                    enabled: false,
                },
                // No questions yet, so it renders nothing: the merchant
                // writes them against their own product attributes.
                s("product_finder", {
                    presentation: "invite",
                    heading_i18n: { ar: "محتار أي واحد تاخذ؟", en: "Not sure which one?", ku: "دڵنیا نیت کامیان؟" },
                    intro_i18n: {
                        ar: "جاوب على سؤالين ونكلك الأنسب إلك",
                        en: "Answer two questions and we'll tell you which fits",
                        ku: "وەڵامی دوو پرسیار بدەرەوە",
                    },
                    result_heading_i18n: { ar: "الأنسب إلك", en: "Your best fit", ku: "باشترین بۆ تۆ" },
                    restart_label_i18n: { ar: "جاوب من جديد", en: "Answer again", ku: "دووبارە وەڵام بدەرەوە" },
                    result_limit: 1,
                    questions: [],
                }),
                catalogGrid(),
                // The promises row: every promise on screen, icon and words.
                s("trust_strip", {
                    style: "soft",
                    wide: "row",
                    pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
                }),
                s("cart_bar"),
            ],
            category: [searchBar(), catalogGrid({ heading_i18n: undefined }), s("cart_bar")],
            product: [
                searchBar(),
                // One photo at a time with its thumbnails under it, in the same
                // column as the title and the button on a wide screen; the
                // saving and the stock are said once, under the price.
                s("pdp_gallery", { layout: "stacked", show_zoom: true, show_thumbnails: true, aspect: "square", look: "plain" }),
                s("pdp_info_block", { show_stock_urgency: true, show_5_star_rating: false, show_sku: false, look: "plain" }),
                s("pdp_variants"),
                // The buy bar: quantity and «أضف للسلة» under the price,
                // pinned to the bottom of a phone as the shopper scrolls.
                s("pdp_add_to_cart", {
                    primary_label_i18n: { ar: "أضف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
                    show_quantity_picker: true,
                    sticky_on_mobile: true,
                }),
                // The terms card: empty until the merchant writes their own
                // terms, and an empty card renders nothing. It carries no
                // heading of its own, since a heading seeded here would name
                // a promise (a warranty) only the merchant can make; the
                // merchant names the card when they fill it.
                s("accordion_richtext", {
                    heading_i18n: undefined,
                    layout: "quiet",
                    items: [],
                }),
                s("product_attributes", { layout: "tiles", heading_i18n: undefined }),
                // One photo of the product in use, once the merchant adds it.
                s("image_gallery", { heading_i18n: undefined, layout: "carousel", images: [] }),
                s("product_attributes", {
                    layout: "table_folded",
                    heading_i18n: { ar: "المواصفات كاملة", en: "Full specs", ku: "هەموو تایبەتمەندییەکان" },
                    start_collapsed: true,
                }),
                // "Ordered with it": the merchant's own bundles only.
                s("product_bundles", { heading_i18n: { ar: "ينطلب وياه", en: "Ordered with it", ku: "لەگەڵیدا داوا دەکرێت" } }),
                s("product_grid", {
                    mode: "auto",
                    query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                    card_style: "catalog",
                    heading_i18n: { ar: "ممكن يعجبك", en: "You may also like", ku: "لەوانەیە بەدڵت بێت" },
                }),
            ],
            ...commerce,
            about: withSearch(story.about),
            faq: withSearch(story.faq),
            contact: withSearch(story.contact),
            track: withSearch(commerce.track),
            policy_shipping: withSearch(commerce.policy_shipping),
            policy_returns: withSearch(commerce.policy_returns),
            policy_privacy: withSearch(commerce.policy_privacy),
            policy_terms: withSearch(commerce.policy_terms),
            // The results page reads `?q=` into the same bar and grid, so a
            // search from the product page lands on the same catalogue.
            search: [searchBar(), catalogGrid({ heading_i18n: undefined }), s("cart_bar")],
        },
    };
}

export const souqTemplate: StoreTemplate = buildSouq();
