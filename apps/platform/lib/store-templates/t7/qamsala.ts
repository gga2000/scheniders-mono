// =====================================================================
// Store template — Qamsala («قمصلة»), men's and youth clothes
// =====================================================================
// The whole window is a black leather jacket, zipped up, with one word
// printed across it. Pull the zip and it falls open on a cobalt lining; the
// shop is inside. Every piece is photographed in that same blue, on a black
// page. Then the question every order of men's clothes starts with, «شكد
// وزنك؟»: the shopper turns a scale to his weight and reads his size.
//
// Near black, cobalt and white. Rubik at its heaviest for the words, IBM
// Plex Sans Arabic for the rest.
//
// Honesty: the scale says «تقريباً» and its table is the merchant's to
// correct; nothing is called original, best selling or on sale.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct } from "../t6/shared";
import { clothesWords } from "./shared";

export const QAMSALA_ID = "t7_qamsala";

const s = makeSectionFactory(QAMSALA_ID);
const SHELF = { ar: "البس", en: "Wear", ku: "لەبەری بکە" };
const SHELF_SUB = { ar: "قماصل وهوديات وبناطيل.", en: "Jackets, hoodies and trousers.", ku: "چاکەت و هودی و پانتۆڵ." };
const MORE = { ar: "كمّل اللبسة", en: "Finish the outfit", ku: "جلەکە تەواو بکە" };

const adapt = clothesWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "لبس شباب، مقاسك علينا", en: "Men's clothes, and your size is on us", ku: "جلی گەنجان، قەبارەکەت لەسەر ئێمەیە" },
    about: {
        ar: "متجر لبس شباب عراقي. نختار القماش والقصّة، ونطلّع وياك المقاس قبل ما تطلب. نأكد الطلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi men's clothes shop. We choose the cloth and the cut, and work out your size with you before you order. We confirm the order with you, and you pay on delivery.",
        ku: "دوکانێکی عێراقیی جلی گەنجانە. قوماش و بڕینەکە هەڵدەبژێرین و پێش داواکردن قەبارەکەت لەگەڵت دەدۆزینەوە. داواکارییەکە لەگەڵت دڵنیا دەکەینەوە و پارە لە کاتی وەرگرتن دەدەیت.",
    },
    see: { ar: "شوف القماصل", en: "See the jackets", ku: "چاکەتەکان ببینە" },
    first: {
        q_i18n: { ar: "شلون أختار المقاس؟", en: "How do I choose my size?", ku: "چۆن قەبارە هەڵبژێرم؟" },
        a_i18n: {
            ar: "دوّر الميزان على وزنك بالصفحة الرئيسية ويطلعلك مقاسك تقريباً. وإذا محتار، راسلنا بطولك ووزنك.",
            en: "Turn the scale to your weight on the home page and you get your size, roughly. Not sure? Send us your height and weight.",
            ku: "لە پەڕەی سەرەکی تەرازووەکە بگەڕێنە بۆ کێشت، قەبارەکەت بە نزیکەیی دەردەکەوێت. دڵنیا نیت؟ باڵا و کێشتمان بۆ بنووسە.",
        },
    },
    shelves: [
        ["jackets", "قماصل", "Jackets"],
        ["tees", "تيشيرتات وهوديات", "Tees and hoodies"],
        ["shirts", "قمصان", "Shirts"],
        ["knitwear", "بلايز شتوية", "Jumpers"],
        ["trousers", "بناطيل", "Trousers"],
    ],
});
const pack = adapt(fashionPack);

export const qamsalaTemplate: StoreTemplate = {
    id: QAMSALA_ID,
    version: 1,
    name_i18n: { en: "Qamsala", ar: "قمصلة" },
    description_i18n: {
        en: "For men's and youth clothes: the screen is a leather jacket. The shopper pulls the zip, it falls open on a blue lining and the shop is inside. Then he sets his weight on a scale and reads his size.",
        ar: "للبس الشباب: الشاشة كلها قمصلة جلد. الزبون يسحب السحّاب وتنفتح على بطانة زرگة والمتجر جوّاها. وبعدها يفتر الميزان على وزنه ويعرف مقاسه.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#0a3cff",
            secondary: "#0a2fd6",
            accent: "#9db4ff",
            surface: "#0b0d12",
            surface_alt: "#171b26",
            ink: "#f4f5f9",
            success: "#3ddc84",
            danger: "#ff6b5e",
        },
        typography: { display: "Rubik", body: "DM Sans", display_ar: "Rubik", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: QAMSALA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: QAMSALA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("jacket_zip"),
            s("weight_size"),
            lookGrid(s, QAMSALA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("photo_ask", {
                dark: true,
                image_url: scene(QAMSALA_ID, "ask"),
                image_wide_url: scene(QAMSALA_ID, "ask-wide"),
                heading_i18n: { ar: "شنو يلبق؟", en: "What suits you?", ku: "چی لێت دێت؟" },
                body_i18n: { ar: "دز صورة لبستك ونكمّلها وياك.", en: "Send a photo of your outfit and we will finish it with you.", ku: "وێنەی جلەکەت بنێرە و لەگەڵت تەواوی دەکەین." },
                button_label_i18n: { ar: "راسلنا واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد أكمّل لبسة", en: "Hi, I want to finish an outfit", ku: "سڵاو، دەمەوێت جلێک تەواو بکەم" },
            }),
        ],
        category: lookCategory(s, QAMSALA_ID, SHELF_SUB),
        product: sceneProduct(s, pack, { lookId: QAMSALA_ID, scene: "jacket", more_i18n: MORE, between: [s("weight_size")] }),
        ...lookCommerce(s, QAMSALA_ID, pack),
        search: lookSearch(s, QAMSALA_ID),
        ...storyPages(s, pack),
    },
};
