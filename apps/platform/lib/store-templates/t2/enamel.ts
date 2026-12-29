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
import { generalPack } from "../content-packs/general";
import { ENAMEL_DETAILS, t } from "./details";
import { PROMISES, lookPages, lookProducts, quietPromoBar } from "./pages";
import { tradePack } from "./trade";

export const ENAMEL_ID = "t2_enamel";
const s = makeSectionFactory(ENAMEL_ID);

const adaptPack = tradePack({
    over: ["general"],
    headline: t("بيتك يستاهل", "Your home deserves it", "ماڵەکەت شایستەیەتی"),
    sub: t(
        "أجهزة للمطبخ والبيت، توصل لبابك وتدفع لما تستلم.",
        "Appliances for the kitchen and home, delivered to your door and paid on arrival.",
        "ئامێر بۆ چێشتخانە و ماڵ، دەگاتە بەر دەرگاکەت و لە کاتی وەرگرتن پارە دەدەیت.",
    ),
    cta: t("شوف الأجهزة", "See the appliances", "ئامێرەکان ببینە"),
    story: t(
        "محل أجهزة منزلية عراقي. دزلنا قياس المكان، ونكلك شنو يدخل بيه قبل ما تطلب.",
        "An Iraqi home appliance shop. Send us the size of the space and we tell you what fits it before you order.",
        "فرۆشگایەکی عێراقین بۆ ئامێری ناوماڵ. پێوانەی شوێنەکەمان بۆ بنێرە، و پێش داواکردن پێت دەڵێین چی تێیدا جێی دەبێتەوە.",
    ),
    tagline: t("أجهزة تدخل بمكانها، وتدفع لما تستلم", "Appliances that fit, paid on delivery", "ئامێر کە لە شوێنی خۆی جێی دەبێتەوە، و لە کاتی وەرگرتن پارە دەدەیت"),
    pillar: {
        title_i18n: t("اسألنا شنو يدخل بمكانك", "Ask us what fits", "بپرسە چی لە شوێنەکەت جێی دەبێتەوە"),
        body_i18n: t(
            "دزلنا قياس المكان على واتساب قبل ما تطلب.",
            "Send us the size of the space on WhatsApp before you order.",
            "پێش داواکردن پێوانەی شوێنەکە لە واتسئاپ بۆمان بنێرە.",
        ),
    },
    promise: t("قيس المكان قبل ما تطلب", "Measure the space before you order", "پێش داواکردن شوێنەکە بپێوە"),
    question: {
        q_i18n: t("شلون أعرف الجهاز يدخل بالمكان؟", "How do I know it fits my space?", "چۆن بزانم ئامێرەکە لە شوێنەکەم جێی دەبێتەوە؟"),
        a_i18n: t(
            "قيس المكان وقارنه بقياس الجهاز بصفحته، وإذا مو متأكد دزلنا القياس على واتساب.",
            "Measure the space and compare it with the size on the product's page. If you are not sure, send us the measurement on WhatsApp.",
            "شوێنەکە بپێوە و لەگەڵ قەبارەی ئامێرەکە لە پەڕەکەیدا بەراوردی بکە، ئەگەر دڵنیا نەبوویت پێوانەکە لە واتسئاپ بۆمان بنێرە.",
        ),
    },
    categories: [
        ["fridges", "ثلاجات", "Fridges", "بەفرگر"],
        ["washers", "غسالات", "Washers", "جلشۆر"],
        ["cookers", "طباخات", "Cookers", "تەباخ"],
        ["kitchen", "أجهزة مطبخ", "Kitchen", "ئامێری چێشتخانە"],
        ["cleaning", "تنظيف", "Cleaning", "پاککردنەوە"],
        ["cooling", "تبريد وتدفئة", "Cooling and heating", "ساردکردنەوە و گەرمکردنەوە"],
    ],
    attributes: ENAMEL_DETAILS,
});
const pack = adaptPack(generalPack);

export const enamelTemplate: StoreTemplate = {
    id: ENAMEL_ID,
    version: 1,
    name_i18n: { ar: "مينا", en: "Enamel" },
    description_i18n: {
        ar: "للأجهزة المنزلية: ثلاجة تنفتح بالإصبع، ومظلة محل قديم، ومطبخ مرسوم بالحجم الحقيقي يبيّن للزبون شنو يدخل بمكانه.",
        en: "For home appliances: a fridge that opens under a finger, an old shop awning, and a kitchen drawn to scale that shows what fits the shopper's space.",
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
        typography: { display: "Beiruti", body: "Noto Sans Arabic", display_ar: "Beiruti", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "none", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    adaptPack,
    globals: {
        promo_bar: quietPromoBar(s, "butter"),
        header: s("site_header", { look_id: ENAMEL_ID, show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { look_id: ENAMEL_ID, tagline_i18n: pack.tagline_i18n }),
    },
    pages: lookPages(s, {
        lookId: ENAMEL_ID,
        pack,
        home: [
            s("enamel_hero", {
                headline_i18n: pack.hero.headline_i18n,
                items: pack.categories.map((c) => ({ label_i18n: c.name_i18n, href: `/categories/${c.slug}` })),
            }),
            s("counter_shelf"),
            lookProducts(s, ENAMEL_ID, {
                heading_i18n: { ar: "على الرفوف", en: "On the shelves", ku: "لەسەر ڕەفەکان" },
                query: { sort: "newest", limit: 8, sold_out_last: true },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
            }),
            s("fit_finder"),
            PROMISES(s, pack, "sign"),
        ],
        facts: "plate",
        productScene: [s("product_size")],
        related: { ar: "يفيدون بيتك هم", en: "Good at home too", ku: "ئەمانەش بۆ ماڵەکەت" },
    }),
};
