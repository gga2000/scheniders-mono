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
import { commercePages, makeSectionFactory, storyPages } from "./common";
import type { ContentPack } from "./content-packs/types";
import { kidsPack } from "./content-packs/kids";
import { trustIcon } from "./content-packs";

export const KIDS_ID = "kids";

const s = makeSectionFactory(KIDS_ID);

/**
 * The pack a new Kids store is given: its niche's categories, filters and
 * size charts (only a kids niche seeds one), with Kids' own promises, story, product policy, questions and
 * footer line, so no pack promises a check at the door, a delivery area or a
 * return window the merchant never set, and every store's words speak of the
 * child's age.
 */
export function adaptKidsPack(niche: ContentPack): ContentPack {
    return {
        ...niche,
        story: kidsPack.story,
        trust: kidsPack.trust,
        trust_bottom: kidsPack.trust,
        pdp_policies: kidsPack.pdp_policies,
        faq: kidsPack.faq,
        faq_orders: kidsPack.faq_orders,
        tagline_i18n: kidsPack.tagline_i18n,
    };
}

const pack = adaptKidsPack(kidsPack);

/** By age, delivery, cash on delivery: what every store here does. */
const trust = () =>
    s("trust_strip", {
        style: "soft",
        wide: "row",
        pills: pack.trust.slice(0, 3).map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

const SEE_ALL = { ar: "شوف كل المنتجات", en: "See everything", ku: "هەموو بەرهەمەکان ببینە" };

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
        adaptPack: adaptKidsPack,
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
                // One column on a wide screen, like the buy panel under it.
                s("pdp_gallery", {
                    layout: "stacked",
                    show_zoom: true,
                    show_thumbnails: true,
                    aspect: "square",
                    stage_tint: true,
                    look: "plain",
                }),
                s("pdp_info_block", { layout: "calm", show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                // The age badge, the size for the stored age, wrap and add.
                s("kids_buy"),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    column: true,
                    items: pack.pdp_policies.map((p) => ({ ...p })),
                }),
            ],
            // The story in one calm column with a way to the products, every
            // question as one quiet list, and a contact page for the footer.
            ...storyPages(s, pack, { link: { label_i18n: SEE_ALL, href: "/products" } }),
            ...commercePages(s, { productCardStyle: "catalog", trust: pack.trust.slice(0, 3) }),
            // The search: the catalogue's own cards with its
            // search field (filled from `?q=`), not the Candy card; products
            // sold by size open their page to pick one.
            search: [
                s("product_grid", {
                    mode: "auto",
                    card_style: "catalog",
                    query: { sort: "newest", limit: 48, sold_out_last: true },
                    heading_i18n: undefined,
                    catalog_controls: true,
                    catalog_page_size: 12,
                    catalog_search: true,
                }),
            ],
        },
    };
}

export const kidsTemplate: StoreTemplate = buildKids();
