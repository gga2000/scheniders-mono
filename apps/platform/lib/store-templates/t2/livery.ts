// =====================================================================
// Store template — Livery («طريق»)
// =====================================================================
// For car accessories. Open sky and one very large question, «شنو سيارتك؟»,
// answered on a number plate: the shopper writes their car once, asks the
// shop what fits it, and finds it again on every product page. Below, the
// shelf is painted panels with racing stripes and prices on plates, and the
// sections are a road sign. The page ends on the road itself.
//
// Honesty: the shop says a part fits only when the merchant wrote that car on
// the product, and never says that one does not. Anything else is a question
// to the merchant, who answers it.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory } from "../common";
import { generalPack } from "../content-packs/general";
import { LIVERY_DETAILS, t } from "./details";
import { PROMISES, lookPages, lookProducts, quietPromoBar } from "./pages";
import { tradePack } from "./trade";

export const LIVERY_ID = "t2_livery";
const s = makeSectionFactory(LIVERY_ID);

const adaptPack = tradePack({
    over: ["general"],
    headline: t("شنو سيارتك؟", "What do you drive?", "ئۆتۆمبێلت چییە؟"),
    sub: t(
        "إكسسوارات وعدّة للسيارة، توصل لبابك وتدفع لما تستلم.",
        "Accessories and gear for the car, delivered to your door and paid on arrival.",
        "ئێکسسوارات و کەلوپەلی ئۆتۆمبێل، دەگاتە بەر دەرگاکەت و لە کاتی وەرگرتن پارە دەدەیت.",
    ),
    cta: t("شوف الموجود", "See what we have", "ئەوەی هەمانە ببینە"),
    story: t(
        "محل إكسسوارات سيارات عراقي. دزلنا سيارتك وموديلها، ونكلك شنو يركب عليها قبل ما تطلب.",
        "An Iraqi car accessories shop. Send us your car and its year, and we tell you what fits before you order.",
        "فرۆشگایەکی عێراقین بۆ ئێکسسواراتی ئۆتۆمبێل. ئۆتۆمبێلەکەت و مۆدێلەکەیمان بۆ بنێرە، و پێش داواکردن پێت دەڵێین چی لەگەڵی دەگونجێت.",
    ),
    tagline: t("اكتب سيارتك، ونكلك شنو يركب عليها", "Write your car and we tell you what fits", "ئۆتۆمبێلەکەت بنووسە، و پێت دەڵێین چی لەگەڵی دەگونجێت"),
    pillar: {
        title_i18n: t("نتأكد يركب", "We check it fits", "دڵنیا دەبینەوە کە دەگونجێت"),
        body_i18n: t(
            "دزلنا السيارة والموديل على واتساب قبل ما تطلب.",
            "Send us the car and year on WhatsApp before you order.",
            "پێش داواکردن ئۆتۆمبێلەکە و مۆدێلەکەی لە واتسئاپ بۆمان بنێرە.",
        ),
    },
    promise: t("تأكد إنها تركب على سيارتك", "Make sure it fits your car", "دڵنیا ببەوە لەگەڵ ئۆتۆمبێلەکەت دەگونجێت"),
    question: {
        q_i18n: t("شلون أعرف القطعة تركب على سيارتي؟", "How do I know a part fits my car?", "چۆن بزانم پارچەکە لەگەڵ ئۆتۆمبێلەکەم دەگونجێت؟"),
        a_i18n: t(
            "اكتب سيارتك وموديلها واسألنا على واتساب من صفحة المنتج قبل ما تطلب.",
            "Write your car and its year, and ask us on WhatsApp from the product's page before you order.",
            "ئۆتۆمبێلەکەت و مۆدێلەکەی بنووسە، و پێش داواکردن لە پەڕەی بەرهەمەکەوە لە واتسئاپ لێمان بپرسە.",
        ),
    },
    categories: [
        ["travel", "سفر", "Travel", "گەشت"],
        ["cameras", "كاميرات", "Cameras", "کامێرا"],
        ["mats", "فرشات", "Mats", "فەرش"],
        ["lights", "لايتات", "Lights", "لایت"],
        ["phone-holders", "حوامل", "Holders", "هەڵگری مۆبایل"],
        ["tyres", "تايرات", "Tyres", "تایە"],
        ["cleaning", "تنظيف", "Cleaning", "پاککردنەوە"],
    ],
    attributes: LIVERY_DETAILS,
});
const pack = adaptPack(generalPack);

export const liveryTemplate: StoreTemplate = {
    id: LIVERY_ID,
    version: 1,
    name_i18n: { ar: "طريق", en: "Livery" },
    description_i18n: {
        ar: "لإكسسوارات السيارات: سما مفتوحة، والزبون يكتب سيارته على رقم ويشوف شنو يركب عليها، والأقسام على لوحة طريق.",
        en: "For car accessories: open sky, a number plate the shopper writes their car on to see what fits it, and sections on a road sign.",
    },
    brand_kit: {
        colors: {
            primary: "#123a78",
            secondary: "#ff6a13",
            accent: "#ffd9bf",
            surface: "#b9dcf2",
            surface_alt: "#eef7fc",
            ink: "#0b1a30",
            success: "#0f6b46",
            danger: "#b3261e",
        },
        typography: { display: "Rubik", body: "IBM Plex Sans Arabic", display_ar: "Rubik", body_ar: "IBM Plex Sans Arabic", scale: "spacious" },
        shape: { radius: "round", border_thickness: "none", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    adaptPack,
    globals: {
        promo_bar: quietPromoBar(s, "ink"),
        header: s("site_header", { look_id: LIVERY_ID, show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { look_id: LIVERY_ID, tagline_i18n: pack.tagline_i18n }),
    },
    pages: lookPages(s, {
        lookId: LIVERY_ID,
        pack,
        home: [
            s("car_picker"),
            lookProducts(s, LIVERY_ID, {
                heading_i18n: { ar: "جاهز للطريق", en: "Road ready", ku: "ئامادەی ڕێگا" },
                query: { sort: "newest", limit: 8, sold_out_last: true },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
            }),
            s("route_list", { items: pack.categories.map((c) => ({ label_i18n: c.name_i18n, href: `/categories/${c.slug}`, image_url: "" })) }),
            PROMISES(s, pack, "band"),
        ],
        facts: "tiles",
        productAsk: [s("car_check")],
        related: { ar: "للطريق هم", en: "Also for the road", ku: "ئەمانەش بۆ ڕێگا" },
        relatedCount: 5,
    }),
};
