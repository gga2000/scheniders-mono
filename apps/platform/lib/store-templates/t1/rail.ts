// =====================================================================
// Store template — The Rail («تعليقة»)
// =====================================================================
// For abaya and modest wear shops. The shop is a quiet dressing room with
// one long clothes rail through it: the home opens on the pieces hanging
// side by side, and the one in the middle turns to face the shopper as she
// swipes. The rail then carries on as the header's lower edge, the top of
// every row of cards and the top of the footer.
//
// Pale pistachio walls, deep olive for words and buttons, a dusty rose only
// for the count on the bag. Noto Naskh Arabic, large and slow, over Readex
// Pro. Square corners.
//
// Honesty: the rail and the cards show the shop's own products, sizes and
// stock. The length guide holds the plain conversion of the abaya sizes
// from inches to centimetres, for the shop to change. No timers, no
// reviews, no delivery days.
// =====================================================================

import type { StoreTemplate } from "../types";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { PLAIN_TRUST, plainPack } from "./shared";

const ID = "t1_rail";
const SCENE = `https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/${ID}/scene.webp`;

const s = makeSectionFactory(ID);

const ALL_PIECES = { ar: "كل القطع", en: "All pieces", ku: "هەموو پارچەکان" };
const pack = plainPack(fashionPack);

function rack(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        look_id: ID,
        // What an older deploy without this look draws; it also keeps the
        // content pack's best-sellers words off a shelf of the newest.
        card_style: "editorial",
        query: { sort: "newest", limit: 8, sold_out_last: true },
        heading_i18n: { ar: "وصل جديد", en: "New in", ku: "تازە گەیشتووە" },
        low_stock_threshold: 3,
        ...overrides,
    });
}

/** The whole shop: departments, sort and search over the same cards. */
const catalogue = (overrides: Record<string, unknown> = {}) =>
    rack({
        query: { sort: "newest", limit: 48, sold_out_last: true },
        heading_i18n: ALL_PIECES,
        catalog_controls: true,
        catalog_page_size: 12,
        ...overrides,
    });

const rail: StoreTemplate = {
    id: ID,
    version: 1,
    name_i18n: { en: "The Rail", ar: "تعليقة" },
    description_i18n: {
        en: "For abayas and modest wear: a quiet room with one clothes rail, where each piece turns to face the shopper as she swipes, and a guide that shows every length in centimetres.",
        ar: "للعبايات واللبس المحتشم: غرفة هادية وتعليقة وحدة طويلة، كل قطعة تلتفت على الزبونة من تسحب، ودليل يبيّن كل طول بالسنتيمتر.",
    },
    adaptPack: plainPack,
    brand_kit: {
        colors: {
            primary: "#3b421c",
            secondary: "#2c3115",
            accent: "#d3a09c",
            surface: "#edecdf",
            surface_alt: "#f7f6ee",
            ink: "#2c3115",
            success: "#3f5a2a",
            danger: "#8a3a3a",
        },
        typography: {
            display: "Playfair Display",
            body: "DM Sans",
            display_ar: "Noto Naskh Arabic",
            body_ar: "Readex Pro",
            scale: "comfortable",
        },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "slow" },
        voice: { formality: "formal" },
    },
    globals: {
        // The room is quiet: no running strip over it. The promises it would
        // carry stand under the rail; the shop can turn it on.
        promo_bar: { ...s("announcement_bar"), enabled: false },
        header: s("site_header", {
            look_id: ID,
            nav_links: [
                { label_i18n: ALL_PIECES, href: "/products" },
                { label_i18n: { ar: "منو احنا", en: "About us", ku: "ئێمە کێین" }, href: "/about" },
                { label_i18n: { ar: "تتبّع الطلب", en: "Track order", ku: "شوێنکەوتنی داواکاری" }, href: "/track" },
            ],
            show_search: true,
            show_cart: true,
            sticky: true,
        }),
        footer: s("site_footer", {
            look_id: ID,
            ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}),
        }),
    },
    pages: {
        home: [
            s("clothes_rail"),
            rack({ see_all_href: "/products", see_all_label_i18n: ALL_PIECES }),
            s("photo_passage", {
                image_url: SCENE,
                image_alt_i18n: {
                    ar: "امرأة بحجاب أبيض وعباية زيتونية مفتوحة تمشي يم قوس",
                    en: "A woman in a white hijab and an open olive abaya walking past an arch",
                    ku: "ژنێک بە حیجابی سپی و عەبای زەیتوونی لە تەنیشت کەوانەیەک دەڕوات",
                },
            }),
            s("length_guide"),
        ],
        category: [catalogue()],
        product: [
            s("pdp_gallery", {
                layout: "carousel",
                show_zoom: true,
                show_thumbnails: true,
                aspect: "portrait",
                stage_tint: false,
                look: "plain",
            }),
            s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false, look: "plain" }),
            s("pdp_variants", { layout: "axes", low_stock_threshold: 3 }),
            // The shop's own measurements, once it writes them.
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
            s("length_guide"),
            rack({
                query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                heading_i18n: { ar: "معلّقة يمها", en: "Hanging beside it", ku: "لە تەنیشتی هەڵواسراون" },
            }),
        ],
        ...commercePages(s, { lookId: ID, trust: PLAIN_TRUST }),
        search: [catalogue({ heading_i18n: { ar: "دوري على قطعة", en: "Find a piece", ku: "بەدوای پارچەیەکدا بگەڕێ" }, catalog_search: true })],
        ...storyPages(s, pack),
    },
};

export const railTemplates: StoreTemplate[] = [rail];
