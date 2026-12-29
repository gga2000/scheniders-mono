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
import { NO_WORDS, PLAIN_TRUST, calmOrders, plainPack, withoutStrips } from "./shared";

const ID = "t1_rail";
const PHOTOS = `https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/${ID}`;
/** Three women walking past the shop's words; the merchant swaps in a photo of
 *  their own. */
const WALK_URL = `${PHOTOS}/walk.webp`;
/** Two hands hanging an abaya, on the page that says who the shop is. */
const ABOUT_URL = `${PHOTOS}/about.webp`;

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
        subheading_i18n: NO_WORDS,
        ...overrides,
    });

const commerce = calmOrders(commercePages(s, { lookId: ID, trust: PLAIN_TRUST }), { look_id: ID });
const story = storyPages(s, pack, { photo: ABOUT_URL });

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
            primary: "#1a210a",
            secondary: "#2c5a1d",
            accent: "#b23f1f",
            surface: "#c2d27c",
            surface_alt: "#e3ecb9",
            ink: "#1a210a",
            success: "#2c5a1d",
            danger: "#a02a14",
        },
        typography: {
            display: "Zain",
            body: "DM Sans",
            display_ar: "Zain",
            body_ar: "Vazirmatn",
            scale: "comfortable",
        },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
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
            s("length_guide"),
            s("photo_passage", {
                image_url: WALK_URL,
                image_alt_i18n: {
                    ar: "ثلاث نسوان بعبايات سودة وكحلية ووردية يمشن بالشمس",
                    en: "Three women in black, navy and rose abayas walking in the sun",
                    ku: "سێ ژن بە عەبای ڕەش و شینی تۆخ و پەمەیی لە بەر هەتاو دەڕۆن",
                },
            }),
        ],
        category: [catalogue()],
        product: [
            s("piece_stage", {
                scene: "rail",
                items: pack.pdp_policies.slice(0, 3),
                add_label_i18n: { ar: "ضيفيها للسلة", en: "Add to the bag", ku: "بیخە سەبەتەوە" },
            }),
            s("length_guide"),
            // Best sellers, not pieces matched to this one, so the title
            // promises no pairing.
            rack({
                query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                heading_i18n: { ar: "قطع ثانية", en: "Other pieces", ku: "پارچەی تر" },
            }),
        ],
        ...commerce,
        cart: withoutStrips(commerce.cart),
        checkout: withoutStrips(commerce.checkout),
        search: [catalogue({ heading_i18n: { ar: "دوري على قطعة", en: "Find a piece", ku: "بەدوای پارچەیەکدا بگەڕێ" }, catalog_search: true })],
        ...story,
        about: withoutStrips(story.about),
    },
};

export const railTemplates: StoreTemplate[] = [rail];
