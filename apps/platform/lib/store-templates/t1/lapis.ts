// =====================================================================
// Store template — Lapis («لازورد»)
// =====================================================================
// For jewellery and watches. The home opens on a jeweller's velvet tray: the
// shop's pieces each in a sunk place, and a loupe the shopper drags to see
// any of them up close. The rest of the shop is the same cloth: photos sit
// in sunk wells, form fields are sunk the same way, and gold is kept for
// what is metal or can be pressed.
//
// Deep lapis page, pearl text, one pale gold; El Messiri headings over Noto
// Sans Arabic (Jost for Latin); small square corners, round only for the
// loupe and the icon buttons.
//
// Honesty: the tray shows the shop's own pieces; metal, karat, weight and
// stone show only when the merchant wrote them on the product; no reviews,
// no certificates, no return window, no delivery time.
// =====================================================================

import type { StoreTemplate } from "../types";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { trustIcon } from "../content-packs";
import { calmOrders } from "./shared";
import { generalPack } from "../content-packs/general";
import type { ContentPack } from "../content-packs/types";

export const LAPIS_ID = "t1_lapis";

const s = makeSectionFactory(LAPIS_ID);

/** The merchant's to replace: hands on blue velvet. */
const SCENE_URL =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_lapis/scene.webp";

const TRUST = [
    { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
    { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate", ku: "گەیاندن بۆ هەموو پارێزگاکان" },
    { ar: "راسلنا على واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
];

const TAGLINE = {
    ar: "مجوهرات وساعات، تشوفها عن قرب قبل ما تطلب.",
    en: "Jewellery and watches you can see up close before you order.",
    ku: "خشڵ و کاتژمێر، پێش داواکردن لە نزیکەوە بیانبینە.",
};

const PACK_TRUST: ContentPack["trust"] = [
    TRUST[0],
    TRUST[1],
    TRUST[2],
    { ar: "نتواصل وياك حتى نأكد الطلب", en: "We contact you to confirm the order", ku: "پەیوەندیت پێوە دەکەین بۆ دڵنیاکردنەوەی داواکاری" },
];

/** The shop's pack without what only the merchant can promise (opening the
 *  parcel first), and in a jeweller's words when it is the neutral pack. */
const adaptPack = (pack: ContentPack): ContentPack => ({
    ...pack,
    trust: PACK_TRUST,
    trust_bottom: PACK_TRUST,
    ...(pack.id === generalPack.id
        ? {
              tagline_i18n: TAGLINE,
              hero: {
                  ...pack.hero,
                  cta_label_i18n: { ar: "شوف القطع", en: "See the pieces", ku: "پارچەکان ببینە" },
              },
              story: {
                  title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
                  body_i18n: {
                      ar: "محل مجوهرات وساعات عراقي. نختار القطع وحدة وحدة ونصوّرها عن قرب، حتى تعرف شنو راح يوصلك. وإذا عندك سؤال عن قياس أو حجر، راسلنا قبل ما تطلب.",
                      en: "An Iraqi jewellery and watch shop. We choose the pieces one by one and photograph them up close, so you know what will arrive. If you have a question about a size or a stone, message us before you order.",
                      ku: "دوکانێکی عێراقیی خشڵ و کاتژمێرین. پارچەکان یەک بە یەک هەڵدەبژێرین و لە نزیکەوە وێنەیان دەگرین، تا بزانیت چیت پێ دەگات. ئەگەر پرسیارت لەبارەی قەبارە یان بەردێک هەیە، پێش داواکردن نامەمان بۆ بنێرە.",
                  },
              },
          }
        : {}),
});

const pack = adaptPack(generalPack);

/** The shop's pieces in their wells. The look draws the cards; the card style
 *  only tells the content packs that the heading is this template's own, so
 *  the newest pieces are never titled "best sellers" (`applyContentPack`). */
function pieces(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        look_id: LAPIS_ID,
        card_style: "editorial",
        query: { sort: "newest", limit: 8, sold_out_last: true },
        heading_i18n: { ar: "قطع المحل", en: "From the shop", ku: "پارچەکانی دوکان" },
        low_stock_threshold: 2,
        ...overrides,
    });
}

const promises = () =>
    s("trust_strip", {
        style: "soft",
        wide: "row",
        pills: TRUST.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

const commerce = calmOrders(commercePages(s, { lookId: LAPIS_ID, trust: TRUST }));

const lapisTemplate: StoreTemplate = {
    id: LAPIS_ID,
    version: 1,
    name_i18n: { en: "Lapis", ar: "لازورد" },
    description_i18n: {
        en: "For jewellery and watches: your pieces on a blue velvet tray with a loupe the shopper moves to see each one up close, and calm dark pages with gold only on the buttons.",
        ar: "للمجوهرات والساعات: قطعك على صينية مخمل زرقة وعدسة يحرّكها الزبون حتى يشوف كل قطعة عن قرب، وصفحات غامقة هادية والذهبي بس للأزرار.",
    },
    adaptPack,
    brand_kit: {
        colors: {
            primary: "#ecc873",
            secondary: "#0b1b4a",
            accent: "#142c69",
            surface: "#050d2c",
            surface_alt: "#0f2259",
            ink: "#eaeef9",
            success: "#8fd6b4",
            danger: "#ffb0a1",
        },
        typography: {
            display: "Jost",
            body: "Jost",
            display_ar: "El Messiri",
            body_ar: "Noto Sans Arabic",
            scale: "comfortable",
        },
        shape: { radius: "soft", border_thickness: "none", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "luxe" },
    },
    globals: {
        header: s("site_header", {
            look_id: LAPIS_ID,
            wordmark_style: "plain",
            show_search: true,
            show_cart: true,
            sticky: true,
        }),
        footer: s("site_footer", {
            look_id: LAPIS_ID,
            tagline_i18n: TAGLINE,
        }),
    },
    pages: {
        home: [
            // The bar above and the promises below already say how you pay.
            s("jewel_tray", { note_i18n: undefined }),
            pieces({
                show_category_links: true,
                see_all_href: "/products",
                see_all_label_i18n: { ar: "كل القطع", en: "All the pieces", ku: "هەموو پارچەکان" },
            }),
            s("velvet_moment", { image_url: SCENE_URL }),
            promises(),
        ],
        category: [
            pieces({
                heading_i18n: { ar: "كل القطع", en: "All the pieces", ku: "هەموو پارچەکان" },
                query: { sort: "newest", limit: 48, sold_out_last: true },
                catalog_controls: true,
                catalog_page_size: 13,
            }),
        ],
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
            s("pdp_variants", { layout: "axes", low_stock_threshold: 2 }),
            s("pdp_add_to_cart", {
                primary_label_i18n: { ar: "أضف للسلة", en: "Add to bag", ku: "بخە ناو سەبەتە" },
                show_quantity_picker: false,
                sticky_on_mobile: true,
            }),
            promises(),
            // The product's own words, then its metal, karat, weight and
            // stone; each only once the merchant writes it.
            s("piece_facts"),
            s("accordion_richtext", {
                layout: "quiet",
                heading_i18n: undefined,
                column: true,
                items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
            }),
            // Best sellers, not pieces matched to this one, so the title
            // promises no pairing.
            pieces({
                query: { sort: "bestsellers", limit: 3, exclude_out_of_stock: true },
                heading_i18n: { ar: "قطع ثانية", en: "Other pieces", ku: "پارچەی تر" },
            }),
        ],
        ...commerce,
        search: [
            pieces({
                heading_i18n: undefined,
                query: { sort: "newest", limit: 48, sold_out_last: true },
                catalog_controls: true,
                catalog_search: true,
                catalog_page_size: 13,
            }),
        ],
        ...storyPages(s, pack),
    },
};

export const lapisTemplates: StoreTemplate[] = [lapisTemplate];
