// =====================================================================
// Store template — Showroom («معرض»)
// =====================================================================
// For furniture, home decor, appliances and other big purchases, where
// people need to picture the piece at home and trust the seller before
// they order. A calm, magazine-like store: a room photo the shopper taps
// piece by piece, rooms to swipe through, one big piece per row on a sand
// panel, a dark band with the steps from the order to the door, and a
// WhatsApp pill for anyone not sure yet. The product page answers "will it
// fit?" with the piece drawn to scale next to a 170 cm person.
//
// Warm paper, sand panels, walnut ink, one clay colour for every action,
// El Messiri headings over Noto Sans Arabic, big soft corners, slow motion.
//
// Honesty: the room photo, its dots, workshop photos, sizes and making
// times are the merchant's own and render nothing until set (the room hero
// is its headline alone until the photo comes); the default words say only
// what every store does (pay on delivery, see it before you pay, the fee
// before you confirm). No warranty, assembly, delivery time or reviews.
// =====================================================================

import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory } from "./common";
import { furniturePack } from "./content-packs/furniture";
import { trustIcon } from "./content-packs";
import { resolvePackHeadings } from "./content-packs/headings";

export const SHOWROOM_ID = "showroom";

const s = makeSectionFactory(SHOWROOM_ID);
const pack = furniturePack;
const H = resolvePackHeadings(pack);

const ASK = { ar: "اسألنا", en: "Ask us", ku: "پرسیار بکە" };

const trust = () =>
    s("trust_strip", {
        style: "soft",
        pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

/** One big piece per row on a sand panel. */
function pieces(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        card_style: "showroom",
        query: { sort: "newest", limit: 6, sold_out_last: true },
        ...overrides,
    });
}

function buildShowroom(): StoreTemplate {
    return {
        id: SHOWROOM_ID,
        version: 1,
        name_i18n: { en: "Showroom", ar: "معرض" },
        description_i18n: {
            en: "For furniture and big purchases: a room the shopper taps piece by piece, one big piece per row, and a 'will it fit?' drawing to scale.",
            ar: "للأثاث والقطع الكبيرة: غرفة الزبون يضغط على قطعها، قطعة كبيرة بكل سطر، ورسمة «تجي ببيتك؟» بالقياس.",
        },
        brand_kit: {
            colors: {
                primary: "#b9573a",
                secondary: "#3a251b",
                accent: "#e5a88c",
                surface: "#faf6ef",
                surface_alt: "#ede3d3",
                ink: "#2a1d16",
                success: "#2f6b4f",
                danger: "#a23a22",
            },
            typography: {
                display: "El Messiri",
                body: "Noto Sans Arabic",
                display_ar: "El Messiri",
                body_ar: "Noto Sans Arabic",
                scale: "comfortable",
            },
            shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
            motion: { enabled: true, speed: "slow" },
            voice: { formality: "casual" },
        },
        globals: {
            header: s("site_header", {
                layout: "floating_pill",
                wordmark_style: "plain",
                show_search: false,
                show_cart: true,
                sticky: true,
                ask_label_i18n: ASK,
            }),
            footer: s("site_footer", {
                layout: "info_panel",
                ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}),
            }),
        },
        pages: {
            home: [
                // The headline alone until the merchant adds a room photo
                // and places their pieces on it.
                s("shop_the_look", {
                    layout: "hero",
                    title_i18n: pack.hero.headline_i18n,
                    heading_i18n: undefined,
                    hint_i18n: { ar: "اضغط على أي قطعة بالغرفة", en: "Tap any piece in the room", ku: "دەست لە هەر پارچەیەک بدە لە ژوورەکەدا" },
                    image_url: "",
                    hotspots: [],
                    show_total: false,
                }),
                s("category_grid", {
                    layout: "rooms",
                    kicker_i18n: { ar: "تسوّق حسب الغرفة", en: "Shop by room", ku: "بەپێی ژوور بکڕە" },
                    heading_i18n: { ar: "كل غرفة وإلها حكاية", en: "Every room has its story", ku: "هەر ژوورێک چیرۆکی خۆی هەیە" },
                    limit: 8,
                }),
                pieces({
                    eyebrow_i18n: pack.bestsellers.eyebrow_i18n,
                    heading_i18n: { ar: "القطع اللي نحبها", en: "The pieces we love", ku: "ئەو پارچانەی خۆشمان دەوێن" },
                    see_all_href: "/products",
                    see_all_label_i18n: { ar: "شوف كل القطع", en: "See every piece", ku: "هەموو پارچەکان ببینە" },
                }),
                // The steps every store takes; workshop photos and a making
                // time join only when the merchant adds them.
                s("order_timeline", { tone: "dark" }),
                trust(),
                s("ask_pill"),
            ],
            category: [
                pieces({ query: { sort: "newest", limit: 24, sold_out_last: true }, heading_i18n: undefined }),
                s("ask_pill"),
            ],
            product: [
                // The whole piece on sand, never cropped: cut-out photos
                // and room photos both show in full.
                s("pdp_gallery", {
                    layout: "stacked",
                    show_zoom: true,
                    show_thumbnails: true,
                    aspect: "square",
                    stage_tint: false,
                    // A piece made to order has no "last few" story to tell.
                    low_stock_threshold: 1,
                }),
                s("pdp_info_block", { layout: "calm", show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                s("pdp_variants", { layout: "axes" }),
                // Renders nothing until the product has its width and height.
                s("fit_preview"),
                s("order_timeline", {
                    tone: "light",
                    kicker_i18n: undefined,
                    heading_i18n: { ar: "شلون توصلك؟", en: "How it reaches you", ku: "چۆن دەگاتە لات؟" },
                    lead_step: true,
                }),
                s("product_grid", {
                    mode: "auto",
                    layout: "list",
                    query: { sort: "newest", limit: 3, sold_out_last: true, same_category: true },
                    heading_i18n: { ar: "تكمّل الغرفة", en: "Completes the room", ku: "ژوورەکە تەواو دەکات" },
                }),
                s("pdp_add_to_cart", {
                    primary_label_i18n: { ar: "اطلب هسه", en: "Order now", ku: "ئێستا داوا بکە" },
                    whatsapp_label_i18n: { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order", ku: "پێش داواکردن پرسیار بکە" },
                    show_quantity_picker: false,
                    sticky_on_mobile: true,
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

export const showroomTemplate: StoreTemplate = buildShowroom();
