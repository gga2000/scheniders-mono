// =====================================================================
// Store template — Shibr («شبر ونص»), children's clothes
// =====================================================================
// A teddy bear in the sun and one word on the wall, «دغدغه». Tickle him: he
// laughs, leaps and lands in his next clothes, and the button under him goes
// to them. Every piece is photographed on him or on his yellow wall. Then
// the way a mother here measures a child, «كم شبر؟»: hand over hand up his
// side, and it tells her his age in clothes.
//
// Sun yellow, chocolate and one red. Alan Sans at its heaviest for the
// words, Noto Sans Arabic for the rest. Two ears on the shop's name and behind
// every photo.
//
// Honesty: the size is «تقريباً» and its table is the merchant's to correct;
// no child is photographed; nothing is called best selling or on sale.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct } from "../t6/shared";
import { clothesWords } from "./shared";

export const SHIBR_ID = "t7_shibr";

const s = makeSectionFactory(SHIBR_ID);
const SHELF = { ar: "لبّسه", en: "Dress him up", ku: "جلی لەبەر بکە" };
const SHELF_SUB = { ar: "لبس بنات وولد.", en: "Clothes for girls and boys.", ku: "جلی کچان و کوڕان." };
const MORE = { ar: "وهاي هم", en: "And these", ku: "ئەمانەش" };

const adapt = clothesWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "لبس للي طوله شبر ونص", en: "Clothes for the ones a hand and a half tall", ku: "جل بۆ ئەوانەی بستێک و نیو بەرزن" },
    about: {
        ar: "متجر لبس أطفال عراقي. نختار القماش الناعم والقصّة المريحة، ونساعدچ بالمقاس قبل ما تطلبين. نأكد الطلب وياچ، والدفع عند الاستلام.",
        en: "An Iraqi children's clothes shop. We choose soft cloth and easy cuts, and help you with the size before you order. We confirm the order with you, and you pay on delivery.",
        ku: "دوکانێکی عێراقیی جلی منداڵانە. قوماشی نەرم و بڕینی ئاسوودە هەڵدەبژێرین و پێش داواکردن لە قەبارەکەدا یارمەتیت دەدەین. داواکارییەکە لەگەڵت دڵنیا دەکەینەوە و پارە لە کاتی وەرگرتن دەدەیت.",
    },
    see: { ar: "شوفي اللبس", en: "See the clothes", ku: "جلەکان ببینە" },
    first: {
        q_i18n: { ar: "شلون أعرف مقاسه؟", en: "How do I know the right size?", ku: "چۆن قەبارەکەی بزانم؟" },
        a_i18n: {
            ar: "قيسي طوله بالشبر بالصفحة الرئيسية ويطلعلچ عمر اللبس. وإذا محتارة، راسلينا بعمره وطوله.",
            en: "Measure the child in hand spans on the home page and you get the age on the label. Not sure? Send us the age and height.",
            ku: "لە پەڕەی سەرەکی باڵای بە بست بپێوە و تەمەنی جلەکە دەردەکەوێت. دڵنیا نیت؟ تەمەن و باڵاکەیمان بۆ بنووسە.",
        },
    },
    shelves: [
        ["boys", "ولادي", "Boys"],
        ["girls", "بناتي", "Girls"],
        ["winter", "للشتا", "Winter"],
        ["sleepwear", "للنوم", "Sleepwear"],
        ["shoes", "أحذية", "Shoes"],
    ],
    kids: true,
});
const pack = adapt(fashionPack);

export const shibrTemplate: StoreTemplate = {
    id: SHIBR_ID,
    version: 1,
    name_i18n: { en: "Shibr", ar: "شبر ونص" },
    description_i18n: {
        en: "For children's clothes: a teddy bear in the sun. Tickle him and he laughs, leaps and lands in other clothes. Then a mother measures her child in hand spans and gets his size.",
        ar: "للبس الأطفال: دب بالشمس. تدغدغه يضحك ويطفر وينزل بلبسة ثانية. وبعدها الأم تقيس طفلها بالشبر ويطلعلها مقاسه.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#d8141c",
            secondary: "#4a1c00",
            accent: "#ffc21a",
            surface: "#fff6dc",
            surface_alt: "#ffe9a8",
            ink: "#4a1c00",
            success: "#2b7a3a",
            danger: "#b3151b",
        },
        typography: { display: "Alan Sans", body: "DM Sans", display_ar: "Alan Sans", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: SHIBR_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: SHIBR_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("bear_outfits"),
            lookGrid(s, SHIBR_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("hand_spans"),
            s("photo_ask", {
                dark: false,
                image_url: scene(SHIBR_ID, "ask"),
                image_wide_url: scene(SHIBR_ID, "ask-wide"),
                heading_i18n: { ar: "ألو؟", en: "Hello?", ku: "ئەلۆ؟" },
                body_i18n: { ar: "گوليلنا عمره وطوله، ونختار وياچ.", en: "Tell us his age and height, and we will choose with you.", ku: "تەمەن و باڵاکەیمان پێ بڵێ، لەگەڵت هەڵدەبژێرین." },
                button_label_i18n: { ar: "راسلينا واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد لبس لطفل", en: "Hi, I am looking for children's clothes", ku: "سڵاو، جلی منداڵم دەوێت" },
            }),
        ],
        category: lookCategory(s, SHIBR_ID, SHELF_SUB),
        product: sceneProduct(s, pack, { lookId: SHIBR_ID, scene: "bear", more_i18n: MORE, between: [s("hand_spans")] }),
        ...lookCommerce(s, SHIBR_ID, pack),
        search: lookSearch(s, SHIBR_ID),
        ...storyPages(s, pack),
    },
};
