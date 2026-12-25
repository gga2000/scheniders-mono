// Store template: Iron («حديد»), sports and gym gear.
// A bar in front of a red wall. The shopper loads it plate by plate and the
// total climbs; then today's muscle picks the gear, and every weight on the
// shelf is as large as it is in the hand.

import { buildT4 } from "../t4/build";
import { generalPack } from "../content-packs/general";
import { gym } from "./trades";

const photo = (name: string) => `/example-products/looks/t5_iron/${name}.webp`;

export const ironTemplate = buildT4({
    id: "t5_iron",
    name_i18n: { en: "Iron", ar: "حديد" },
    description_i18n: {
        en: "For gym and sports gear: a bar the shopper loads plate by plate while the total climbs, gear by today's muscle, and every weight in giant numbers.",
        ar: "لمعدات الرياضة: بار يحمّله الزبون قرص قرص والوزن يصعد، معدات حسب عضلة اليوم، وكل وزن برقم عملاق.",
        ku: "بۆ کەرەستەی وەرزش: باڕێک کڕیار پلێت بە پلێت بارى دەکات و کێشەکە بەرز دەبێتەوە، کەرەستە بەپێی ماسولکەی ئەمڕۆ، و هەر کێشێک بە ژمارەیەکی زەبەلاح.",
    },
    brand_kit: {
        colors: {
            primary: "#c63c17",
            secondary: "#8a2413",
            accent: "#ff7a45",
            surface: "#1a0f0a",
            surface_alt: "#2e1c14",
            ink: "#fff1e6",
            success: "#7ddb98",
            danger: "#ff9079",
        },
        typography: { display: "Rubik", body: "Rubik", display_ar: "Estedad", body_ar: "Estedad", scale: "comfortable" },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    pack: generalPack,
    trade: gym,
    cardFact: "weight",
    tagline: { ar: "حديد يوصل لباب البيت.", en: "Iron, brought to your door.", ku: "ئاسن دەگاتە بەر دەرگات." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "حديد للبيت وللقاعة، ووزن كل قطعة مكتوب يمها. كلنا شكد مساحتك ونختار وياك، وتدفع كاش لما توصلك.",
            en: "Iron for the home and the gym, with the weight of every piece written beside it. Tell us how much room you have and we choose with you. You pay in cash when it arrives.",
            ku: "ئاسن بۆ ماڵ و هۆڵ، کێشی هەر پارچەیەک لە تەنیشتی نووسراوە. پێمان بڵێ چەند شوێنت هەیە و پێکەوە هەڵدەبژێرین. کاتێک دەگات بە کاش پارە دەدەیت.",
        },
    },
    shopLabel: { ar: "شوف الحديد", en: "See the iron", ku: "ئاسنەکان ببینە" },
    aboutPhoto: photo("room"),
    productAfter: (s) => [
        s("big_facts"),
        s("muscle_map", { heading_i18n: { ar: "شيشغّل؟", en: "What does it train?", ku: "کام ماسولکە دەوروژێنێت؟" } }),
    ],
    catalogLine: { ar: "", en: "", ku: "" },
    quantityPrices: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("load_bar"),
        s("muscle_map"),
        grid({
            heading_i18n: { ar: "الحديد", en: "The iron", ku: "ئاسنەکان" },
            query: { sort: "newest", limit: 10, sold_out_last: true },
            see_all_label_i18n: { ar: "كل المعدات", en: "All the gear", ku: "هەموو کەرەستەکان" },
            see_all_href: "/products",
        }),
        s("photo_ask", {
            image_url: photo("room"),
            image_wide_url: photo("room-wide"),
            dark: true,
            heading_i18n: { ar: "تجهّز قاعة؟", en: "Fitting out a gym?", ku: "هۆڵێک ئامادە دەکەیت؟" },
            body_i18n: undefined,
            button_label_i18n: { ar: "دزلنا المساحة", en: "Send us the space", ku: "ڕووبەرەکە بنێرە" },
            whatsapp_message_i18n: {
                ar: "مرحبا، أجهّز قاعة ومساحتها:",
                en: "Hi, I am fitting out a gym. The space is:",
                ku: "سڵاو، هۆڵێک ئامادە دەکەم و ڕووبەرەکەی:",
            },
        }),
        s("cart_bar"),
    ],
});
