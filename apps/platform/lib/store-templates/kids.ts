// =====================================================================
// Store template — Kids («أطفال»)
// =====================================================================
// For toy shops and kids' clothes and shoes, where the first question is
// always "how old is the child?". The shopper slides the age once: the
// bunny grows, and the grid shows only what suits that age. Opening shoes
// or clothes marks the size for that age as a suggestion from the store's
// own chart, and gift wrap is one switch when the store wraps.
//
// Warm cream, sky, peach, mint and sun tints behind the cards, ink text,
// one orange for every action with ink on it (never white), Changa
// headings over Rubik, pill buttons, round cards and bouncy motion.
//
// Honesty: ages, sizes, stock and prices are the merchant's own; the age
// picker hides until a product has ages; the size chart suggests nothing
// until the merchant reviews it; wrap shows only when they turn it on. No
// safety or certification claims, no reviews, no timers.
// =====================================================================

import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory } from "./common";
import { kidsPack } from "./content-packs/kids";
import { trustIcon } from "./content-packs";
import { resolvePackHeadings } from "./content-packs/headings";

export const KIDS_ID = "kids";

const s = makeSectionFactory(KIDS_ID);
const pack = kidsPack;
const H = resolvePackHeadings(pack);

/** By age, delivery, cash on delivery: what every store here does. */
const trust = () =>
    s("trust_strip", {
        style: "soft",
        pills: pack.trust.slice(0, 3).map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

const AGE_HEADING = { ar: "شكد عمره؟", en: "How old?", ku: "تەمەنی چەندە؟" };

/** The slider and the grid that follows it, as on the home page. */
const shopByAge = () => [
    s("age_picker", { heading_i18n: AGE_HEADING, max_age: 12 }),
    s("age_grid", { heading_i18n: undefined, show_categories: true, limit: 60 }),
];

function buildKids(): StoreTemplate {
    return {
        id: KIDS_ID,
        version: 1,
        name_i18n: { en: "Kids", ar: "أطفال" },
        description_i18n: {
            en: "For toys and kids' clothes and shoes: the shopper slides the child's age, sees only what suits it, gets the size for that age from your own chart, and wraps it as a gift with one switch.",
            ar: "للألعاب وملابس وأحذية الأطفال: الزبون يحدد عمر الطفل، يشوف بس اللي يناسبه، ياخذ القياس المناسب لعمره من جدولك، ويغلفها هدية بضغطة.",
        },
        brand_kit: {
            colors: {
                primary: "#ff7a3d",
                secondary: "#23201f",
                accent: "#fff0b8",
                surface: "#fffbf5",
                surface_alt: "#e2f0fa",
                ink: "#23201f",
                success: "#2f7a57",
                danger: "#a23a22",
            },
            typography: {
                display: "Changa",
                body: "Rubik",
                display_ar: "Changa",
                body_ar: "Rubik",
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
                    title_i18n: { ar: "كل لعبة، بعمرها الصح.", en: "Every toy, at the right age.", ku: "هەموو یارییەک، بە تەمەنی دروستی." },
                    highlight_i18n: { ar: "بعمرها", en: "right age", ku: "تەمەنی" },
                    sub_i18n: {
                        ar: "قلّنا عمر الطفل، ونرتبلك الألعاب والملابس اللي تناسبه.",
                        en: "Tell us the child's age and we sort the toys and clothes that suit it.",
                        ku: "تەمەنی منداڵەکەمان پێ بڵێ، ئەو یاری و جلانەی بۆی دەگونجێن ڕیز دەکەین.",
                    },
                    cta_label_i18n: AGE_HEADING,
                    cta_href: "#age",
                    products_fallback: true,
                }),
                // Hidden until a product carries its ages.
                ...shopByAge(),
                trust(),
                s("cart_bar"),
            ],
            category: [...shopByAge(), s("cart_bar")],
            product: [
                s("pdp_gallery", {
                    layout: "carousel",
                    show_zoom: false,
                    show_thumbnails: false,
                    aspect: "square",
                    stage_tint: true,
                }),
                s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                // The age badge, the size for the stored age, wrap and add.
                s("kids_buy"),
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

export const kidsTemplate: StoreTemplate = buildKids();
