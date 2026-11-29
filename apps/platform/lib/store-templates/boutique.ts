// =====================================================================
// Store template — Boutique («بوتيك»)
// =====================================================================
// For clothing, shoes and bags, where every piece comes in colours and
// sizes. The home opens on full-screen stories: a few big photos that
// play one after the other, tap to go back or forward, hold to pause.
// The new pieces follow as tall editorial cards that already show which
// sizes are left and which colours exist; one photo of a whole outfit
// lets the shopper tap each piece on it. On the product page she picks a
// colour and the photo paints itself in that colour, then a size, and
// only the sizes that exist in that colour stay open; the size guide
// sits folded right under the pickers.
//
// Paper white page, a warm grey stage behind every photo, one deep green
// for every action, Alexandria headings over Noto Sans Arabic, pill
// corners.
//
// Honesty: the stories show the merchant's own products until the
// merchant adds their own photos; sizes and colours on cards and pickers
// come from the product's real variants (a missing or switched-off
// combination is struck through, never invented); the look renders
// nothing until the merchant places real products on a real photo; the
// size guide renders nothing until the merchant writes it; no reviews,
// no "only today" timers, no fake stock.
// =====================================================================

import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory } from "./common";
import { fashionPack } from "./content-packs/fashion";
import { trustIcon } from "./content-packs";
import { resolvePackHeadings } from "./content-packs/headings";

export const BOUTIQUE_ID = "boutique";

const s = makeSectionFactory(BOUTIQUE_ID);
const pack = fashionPack;
const H = resolvePackHeadings(pack);

const NEW_IN = { ar: "وصل جديد", en: "New in", ku: "تازە گەیشتووە" };

/** Shop by department: one row of small photo tiles, each a link. */
const departments = (heading = true) =>
    s("category_grid", {
        heading_i18n: heading ? { ar: "تسوّق حسب القسم", en: "Shop by department", ku: "بەپێی بەش بکڕە" } : undefined,
        layout: "tiles",
        columns: 4,
        limit: 8,
    });

/** The pieces as tall editorial cards: sizes left and colours on each. */
function editorialGrid(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        query: { sort: "newest", limit: 8, sold_out_last: true },
        card_style: "editorial",
        heading_i18n: NEW_IN,
        low_stock_threshold: 3,
        ...overrides,
    });
}

/** The shoppable outfit photo. Empty until the merchant places pieces. */
const look = () =>
    s("shop_the_look", {
        heading_i18n: { ar: "الإطلالة كاملة", en: "The whole look", ku: "هەموو جلەکە" },
        hint_i18n: { ar: "اضغط على النقاط", en: "Tap the dots", ku: "کرتە لە خاڵەکان بکە" },
        image_url: "",
        hotspots: [],
        show_total: true,
    });

function buildBoutique(): StoreTemplate {
    return {
        id: BOUTIQUE_ID,
        version: 1,
        name_i18n: { en: "Boutique", ar: "بوتيك" },
        description_i18n: {
            en: "For clothing, shoes and bags: full-screen stories, cards that show the sizes left, a photo that changes with the colour, and a whole outfit to shop from one photo.",
            ar: "للملابس والأحذية والحقائب: قصص بكامل الشاشة، كروت تبيّن المقاسات المتوفرة، صورة تتلوّن حسب اللون، وإطلالة كاملة تتسوّق منها بصورة وحدة.",
        },
        brand_kit: {
            colors: {
                primary: "#1f4d3a",
                secondary: "#15171a",
                accent: "#dde5d6",
                surface: "#fbfaf7",
                surface_alt: "#e9e7e1",
                ink: "#15171a",
                success: "#1f4d3a",
                danger: "#9a3b1e",
            },
            typography: {
                display: "Alexandria",
                body: "Noto Sans Arabic",
                display_ar: "Alexandria",
                body_ar: "Noto Sans Arabic",
                scale: "comfortable",
            },
            shape: { radius: "pill", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
            motion: { enabled: true, speed: "normal" },
            voice: { formality: "casual" },
        },
        globals: {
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
                // The merchant's own photos once added; until then the
                // first in-stock products with a photo, each a story.
                s("hero_stories", {
                    slides: [],
                    interval_seconds: 5,
                    products_fallback: true,
                    // The button on the merchant's own photos; a product
                    // story says «شوف القطعة».
                    cta_label_i18n: pack.hero.cta_label_i18n,
                }),
                departments(),
                editorialGrid({
                    card_stagger: true,
                    see_all_href: "/products",
                    see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
                }),
                look(),
                s("trust_strip", {
                    style: "soft",
                    pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
                }),
            ],
            category: [
                departments(false),
                // The full catalogue: chips, sort and filters over the
                // department's pieces, in the same editorial cards.
                editorialGrid({
                    heading_i18n: undefined,
                    query: { sort: "newest", limit: 48, sold_out_last: true },
                    catalog_controls: true,
                    catalog_page_size: 12,
                }),
            ],
            product: [
                // A colour pick paints the photo in that colour's own image.
                s("pdp_gallery", {
                    layout: "carousel",
                    show_zoom: true,
                    show_thumbnails: true,
                    aspect: "portrait",
                    stage_tint: false,
                }),
                s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                // Colour as swatches, size as chips; a size with no variant
                // in the chosen colour is struck through.
                s("pdp_variants", { layout: "axes", low_stock_threshold: 3 }),
                // The size guide, folded, under the pickers. Renders nothing
                // until the merchant writes the product's measurements.
                s("product_attributes", {
                    layout: "table_folded",
                    attribute_keys: ["size_chart", "model_wears"],
                    heading_i18n: { ar: "دليل المقاسات", en: "Size guide", ku: "ڕێبەری قەبارە" },
                    start_collapsed: true,
                }),
                s("pdp_add_to_cart", {
                    primary_label_i18n: { ar: "اطلب هسه", en: "Order now", ku: "ئێستا داوا بکە" },
                    show_quantity_picker: false,
                    sticky_on_mobile: true,
                }),
                // Fabric and fit, from the merchant's own values.
                s("product_attributes", {
                    layout: "table",
                    attribute_keys: ["material", "fit", "season"],
                    heading_i18n: { ar: "القماش والقصّة", en: "Fabric and fit", ku: "قوماش و بڕین" },
                }),
                look(),
                editorialGrid({
                    query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                    heading_i18n: { ar: "يلبق وياه", en: "Goes with it", ku: "لەگەڵی دەگونجێت" },
                }),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
                }),
            ],
            about: [s("brand_story"), s("pillars_grid")],
            faq: [s("faq_accordion", { heading_i18n: H.faq.title_i18n, items: [...pack.faq, ...pack.faq_orders] })],
            ...commercePages(s),
        },
    };
}

export const boutiqueTemplate: StoreTemplate = buildBoutique();
