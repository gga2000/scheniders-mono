// =====================================================================
// Store template — Gifts («هدايا»)
// =====================================================================
// For flower shops, gift boxes, chocolates and balloons: any seller whose
// buyer is not the person who receives the order. "Send a feeling, not a
// parcel": the shopper picks the occasion, picks the gift, writes the card
// and watches it fill in, says who gets it and when, and chooses who pays.
// The surprise is protected in code: the order's customer is the sender,
// so every confirmation goes to them, never to the receiver.
//
// Cream paper, a mist and a blush behind the cards, plum ink, one lilac for
// every action, Reem Kufi headings over Noto Sans Arabic, pill buttons and
// 32px cards.
//
// Honesty: the hero photo is the merchant's own (until then their first
// product photo); the occasion tiles show only occasions a gift is tagged
// with; the ready messages are the merchant's to edit; delivery days come
// from their own schedule and show nothing until they set one. No
// same-day, no "fresh flowers", no reviews, no timers.
// =====================================================================

import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory } from "./common";
import { giftsPack } from "./content-packs/gifts";
import { trustIcon } from "./content-packs";
import { resolvePackHeadings } from "./content-packs/headings";

export const GIFTS_ID = "gifts";

const s = makeSectionFactory(GIFTS_ID);
const pack = giftsPack;
const H = resolvePackHeadings(pack);

/** What the gift flow itself does, and cash on delivery. */
const trust = () =>
    s("trust_strip", {
        style: "soft",
        pills: pack.trust.slice(0, 3).map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

const STEPS = [
    {
        title_i18n: { ar: "اختار الهدية", en: "Pick the gift", ku: "دیارییەکە هەڵبژێرە" },
        body_i18n: { ar: "حسب المناسبة", en: "By the occasion", ku: "بەپێی بۆنەکە" },
    },
    {
        title_i18n: { ar: "اكتب الكارت", en: "Write the card", ku: "کارتەکە بنووسە" },
        body_i18n: { ar: "أو اختار رسالة جاهزة", en: "Or pick a ready message", ku: "یان نامەیەکی ئامادە هەڵبژێرە" },
    },
    {
        title_i18n: { ar: "قول لمن ومتى", en: "Say who and when", ku: "بڵێ بۆ کێ و کەی" },
        body_i18n: { ar: "نوصلها، وإنت تختار شلون تدفع", en: "We take it, and you choose how to pay", ku: "دەیگەیەنین، تۆش شێوەی پارەدان هەڵدەبژێریت" },
    },
];

function buildGifts(): StoreTemplate {
    return {
        id: GIFTS_ID,
        version: 1,
        name_i18n: { en: "Gifts", ar: "هدايا" },
        description_i18n: {
            en: "For flowers and gift boxes: the shopper picks the occasion, writes the card and watches it fill in, says who gets it and when, and chooses who pays. We confirm with the sender, never the receiver.",
            ar: "للورد وعلب الهدايا: الزبون يختار المناسبة، يكتب الكارت ويشوفه يتعبى، يقول لمن ومتى، ويختار منو يدفع. نتصل بالمرسل، مو بالمستلم.",
        },
        brand_kit: {
            colors: {
                primary: "#6f4aa8",
                secondary: "#2b2233",
                accent: "#f9e4e6",
                surface: "#fcf8f5",
                surface_alt: "#f1e9f5",
                ink: "#2b2233",
                success: "#2f7a57",
                danger: "#a23a22",
            },
            typography: {
                display: "Reem Kufi",
                body: "Noto Sans Arabic",
                display_ar: "Reem Kufi",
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
                show_search: false,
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
                s("hero_menu", {
                    title_i18n: { ar: "خلّي الهدية تحچي عنك", en: "Let the gift speak for you", ku: "با دیارییەکە لە جیاتی تۆ قسە بکات" },
                    highlight_i18n: { ar: "تحچي", en: "speak", ku: "قسە" },
                    sub_i18n: {
                        ar: "اختار المناسبة والهدية، واكتب الكارت بكلامك إنت.",
                        en: "Pick the occasion and the gift, and write the card in your own words.",
                        ku: "بۆنە و دیارییەکە هەڵبژێرە، کارتەکەش بە قسەی خۆت بنووسە.",
                    },
                    cta_label_i18n: { ar: "شنو المناسبة؟", en: "What's the occasion?", ku: "بۆنەکە چییە؟" },
                    cta_href: "#occasion",
                    products_fallback: true,
                }),
                // A tile shows only once a gift is tagged with its occasion.
                s("occasion_picker", { limit: 12 }),
                // The card-writer teaser; it also lets the rail open the sheet.
                s("gift_flow", { messages: pack.gift_messages ?? [] }),
                s("order_timeline", {
                    tone: "light",
                    kicker_i18n: undefined,
                    heading_i18n: { ar: "بثلاث خطوات", en: "In three steps", ku: "بە سێ هەنگاو" },
                    steps: STEPS,
                    lead_step: false,
                }),
                trust(),
            ],
            category: [
                s("product_grid", {
                    mode: "auto",
                    query: { sort: "newest", limit: 24, sold_out_last: true },
                    heading_i18n: undefined,
                }),
            ],
            product: [
                s("pdp_gallery", {
                    layout: "carousel",
                    show_zoom: false,
                    show_thumbnails: false,
                    aspect: "square",
                    stage_tint: true,
                }),
                s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                // «أهديها» opens the three-step sheet for this gift.
                s("gift_flow", { messages: pack.gift_messages ?? [] }),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    items: pack.pdp_policies.map((p) => ({ ...p })),
                }),
            ],
            about: [s("brand_story"), s("pillars_grid")],
            faq: [s("faq_accordion", { heading_i18n: H.faq.title_i18n, items: [...pack.faq, ...pack.faq_orders] })],
            ...commercePages(s),
        },
    };
}

export const giftsTemplate: StoreTemplate = buildGifts();
