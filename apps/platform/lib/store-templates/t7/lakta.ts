// =====================================================================
// Store template — Lakta («لكطة»), bale and outlet shops
// =====================================================================
// The screen is a heap of clothes and one word, «نبّش». Pull a sleeve and the
// piece comes away, until one of the shop's own is bare and comes up with
// its paper tag: «لكطة!». Then the question every bale shop hears first,
// «شكد ويّاك؟»: tap what you have on you, and the basket throws up what that
// buys.
//
// One green, from the wall the pieces hang on to the bale at the page's
// foot, and one pink for what was found. Lalezar for the words, IBM Plex
// Sans Arabic for the rest. Every price is written on a paper tag.
//
// Honesty: nothing is called a brand, original, new or on sale; «قطعة وحدة»
// stands only on a piece the shop really has one of.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct } from "../t6/shared";
import { clothesWords } from "./shared";

export const LAKTA_ID = "t7_lakta";

const s = makeSectionFactory(LAKTA_ID);
const SHELF = { ar: "لگيناها", en: "Our finds", ku: "دۆزیمانەوە" };
const SHELF_SUB = { ar: "قطع نقّيناها من البالة، وكل وحدة سعرها عليها.", en: "Pieces we picked out of the bale, each with its price on it.", ku: "پارچەکان لە باڵە هەڵمانبژاردوون و هەر یەکە نرخی خۆی لەسەرە." };
const MORE = { ar: "لكطات غيرها", en: "More finds", ku: "دۆزراوەی تر" };

const adapt = clothesWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "نبّش وطلّع لكطتك", en: "Dig in and find yours", ku: "بگەڕێ و هی خۆت بدۆزەوە" },
    about: {
        ar: "متجر بالة عراقي. نفتح البالة وننقّي منها قطعة قطعة، ونصوّر كل قطعة مثل ما هي ونكتب سعرها عليها. نأكد الطلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi bale shop. We open the bale and pick through it piece by piece, photograph each one as it is and write its price on it. We confirm the order with you, and you pay on delivery.",
        ku: "دوکانێکی باڵەی عێراقی. باڵەکە دەکەینەوە و پارچە بە پارچە هەڵدەبژێرین، وێنەی هەر پارچەیەک وەک خۆی دەگرین و نرخەکەی لەسەر دەنووسین. داواکارییەکە لەگەڵت دڵنیا دەکەینەوە و پارە لە کاتی وەرگرتن دەدەیت.",
    },
    see: { ar: "شوف اللكطات", en: "See the finds", ku: "دۆزراوەکان ببینە" },
    first: {
        q_i18n: { ar: "شلون أختار المقاس؟", en: "How do I choose my size?", ku: "چۆن قەبارە هەڵبژێرم؟" },
        a_i18n: {
            ar: "شوف مقاس قطعة عندك تناسبك واختار مثله. وإذا محتار، راسلنا قبل ما تطلب.",
            en: "Pick the same size as a piece you own that fits. Not sure? Message us before you order.",
            ku: "هەمان قەبارەی پارچەیەک هەڵبژێرە کە لێت دێت. دڵنیا نیت؟ پێش داواکردن نامەمان بۆ بنێرە.",
        },
    },
    shelves: [
        ["tops", "بلايز وقمصان", "Tops"],
        ["jackets", "قماصل وجواكيت", "Jackets"],
        ["dresses", "نفانيف", "Dresses"],
        ["shoes", "أحذية", "Shoes"],
        ["bags", "جنط", "Bags"],
    ],
});
const pack = adapt(fashionPack);

export const laktaTemplate: StoreTemplate = {
    id: LAKTA_ID,
    version: 1,
    name_i18n: { en: "Lakta", ar: "لكطة" },
    description_i18n: {
        en: "For bale and outlet shops: the screen is a heap of clothes the shopper digs through until a piece comes up with its price tag. Then he says how much he has on him and the basket throws up what that buys.",
        ar: "للبالات والأوتليت: الشاشة كومة ملابس ينبّش بيها الزبون لحد ما تطلع قطعة وعليها سعرها. وبعدها يگول شكد وياه والسلّة تطلّعله اللي يناسب فلوسه.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#d8125f",
            secondary: "#0a5228",
            accent: "#8fe0a6",
            surface: "#f2faf1",
            surface_alt: "#deefdd",
            ink: "#0b2e17",
            success: "#0d7a3a",
            danger: "#b3213f",
        },
        typography: { display: "Lalezar", body: "DM Sans", display_ar: "Lalezar", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: LAKTA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: LAKTA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("pile_dig"),
            lookGrid(s, LAKTA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("price_baskets"),
            s("photo_ask", {
                dark: true,
                image_url: scene(LAKTA_ID, "ask"),
                image_wide_url: scene(LAKTA_ID, "ask-wide"),
                heading_i18n: { ar: "تدوّر شي؟", en: "After something?", ku: "بەدوای شتێکدا دەگەڕێیت؟" },
                body_i18n: { ar: "دز صورته وندوّر عليه وياك.", en: "Send a photo of it and we will look for it with you.", ku: "وێنەکەی بنێرە و لەگەڵت بەدوایدا دەگەڕێین." },
                button_label_i18n: { ar: "راسلنا واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
                whatsapp_message_i18n: { ar: "مرحبا، أدوّر على هاي القطعة", en: "Hi, I am looking for a piece like this", ku: "سڵاو، بەدوای ئەم پارچەیەدا دەگەڕێم" },
            }),
        ],
        category: lookCategory(s, LAKTA_ID, SHELF_SUB),
        product: sceneProduct(s, pack, { lookId: LAKTA_ID, scene: "bale", more_i18n: MORE }),
        ...lookCommerce(s, LAKTA_ID, pack),
        search: lookSearch(s, LAKTA_ID),
        ...storyPages(s, pack),
    },
};
