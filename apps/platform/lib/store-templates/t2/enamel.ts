// =====================================================================
// Store template — Enamel («مينا»)
// =====================================================================
// For home appliances. An old neighbourhood appliance shop, freshly painted:
// a scalloped awning over the page, the opening line on an enamel plate, a
// kitchen drawn to scale with every appliance at its real height, a gap the
// shopper sets to the width they have, and cupboards with prices hung from
// the shelf edge. Mint, cream and oxblood; a checkered floor at the end.
//
// Honesty: heights and widths come only from the sizes on the products, and
// both scale drawings stay away when the sizes are missing.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory } from "../common";
import { trustIcon } from "../content-packs";
import { generalPack } from "../content-packs/general";
import { PROMISES, lookPages, lookProducts, quietPromoBar } from "./pages";
import { num, t, text, tradePack } from "./trade";

export const ENAMEL_ID = "t2_enamel";
const s = makeSectionFactory(ENAMEL_ID);

const adaptPack = tradePack({
    over: ["general"],
    headline: t("بيتك يستاهل", "Your home deserves it"),
    sub: t("أجهزة للمطبخ والبيت، قياساتها مكتوبة، توصل لبابك وتدفع لما تستلم.", "Appliances for the kitchen and home, with their sizes written, delivered to your door and paid on arrival."),
    cta: t("شوف الأجهزة", "See the appliances"),
    story: t("محل أجهزة منزلية عراقي. نكتب قياس كل جهاز وسعته، حتى تتأكد يدخل بمكانه قبل ما يوصل لبابك.", "An Iraqi home appliance shop. We write the size and capacity of every appliance, so you know it fits before it reaches your door."),
    tagline: t("أجهزة تدخل بمكانها، وتدفع لما تستلم", "Appliances that fit, paid on delivery"),
    pillar: { title_i18n: t("القياس مكتوب", "The size is written"), body_i18n: t("العرض والطول والعمق بصفحة كل جهاز.", "Width, height and depth on every appliance's page.") },
    promise: t("القياسات مكتوبة على كل جهاز", "Sizes on every appliance"),
    question: { q_i18n: t("شلون أعرف الجهاز يدخل بالمكان؟", "How do I know it fits my space?"), a_i18n: t("قيس المكان وقارنه بقياس الجهاز بصفحته، وإذا مو متأكد دزلنا القياس على واتساب.", "Measure the space and compare it with the size on the product's page. If you are not sure, send us the measurement on WhatsApp.") },
    categories: [
        ["fridges", "ثلاجات", "Fridges"],
        ["washers", "غسالات", "Washers"],
        ["cookers", "طباخات", "Cookers"],
        ["kitchen", "أجهزة مطبخ", "Kitchen"],
        ["cleaning", "تنظيف", "Cleaning"],
        ["cooling", "تبريد وتدفئة", "Cooling and heating"],
    ],
    attributes: [
        num("capacity_l", "السعة", "Capacity", "لتر", "L", 1000, 1),
        num("load_kg", "تشيل", "Load", "كيلو", "kg", 30, 2),
        num("power_w", "القوة", "Power", "واط", "W", 5000, 3),
        num("noise_db", "الصوت", "Noise", "ديسيبل", "dB", 100, 4),
        text("warranty", "الكفالة", "Warranty", 5),
    ],
});
const pack = adaptPack(generalPack);

export const enamelTemplate: StoreTemplate = {
    id: ENAMEL_ID,
    version: 1,
    name_i18n: { ar: "مينا", en: "Enamel" },
    description_i18n: {
        ar: "للأجهزة المنزلية: مظلة محل قديم، مطبخ مرسوم بالحجم الحقيقي، والزبون يحدد عرض مكانه ويشوف شنو يدخل بيه.",
        en: "For home appliances: an old shop awning, a kitchen drawn to scale, and a gap the shopper sets to see what fits.",
    },
    brand_kit: {
        colors: {
            primary: "#7c1f2c",
            secondary: "#e3ecdf",
            accent: "#9cc4ab",
            surface: "#fbf5e6",
            surface_alt: "#c9dfcf",
            ink: "#2c1917",
            success: "#2f6b4a",
            danger: "#a5281b",
        },
        typography: { display: "Reem Kufi", body: "Noto Sans Arabic", display_ar: "Reem Kufi", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "none", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    adaptPack,
    globals: {
        promo_bar: quietPromoBar(s),
        header: s("site_header", { look_id: ENAMEL_ID, show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { look_id: ENAMEL_ID, tagline_i18n: pack.tagline_i18n }),
    },
    pages: lookPages(s, {
        lookId: ENAMEL_ID,
        pack,
        home: [
            s("enamel_hero", {
                headline_i18n: { ...pack.hero.headline_i18n, ku: "ماڵەکەت شایستەیە" },
                items: pack.categories.map((c) => ({ label_i18n: c.name_i18n, href: `/categories/${c.slug}`, image_url: "" })),
            }),
            s("counter_shelf"),
            lookProducts(s, ENAMEL_ID, {
                heading_i18n: { ar: "على الرفوف", en: "On the shelves", ku: "لەسەر ڕەفەکان" },
                query: { sort: "newest", limit: 8, sold_out_last: true },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
            }),
            s("fit_finder"),
            PROMISES(s, pack, trustIcon),
        ],
        facts: "plate",
        specsHeading: { ar: "مواصفاته", en: "Specifications", ku: "تایبەتمەندییەکان" },
        related: { ar: "يفيدون بيتك هم", en: "Good at home too", ku: "ئەمانەش بۆ ماڵەکەت" },
    }),
};
