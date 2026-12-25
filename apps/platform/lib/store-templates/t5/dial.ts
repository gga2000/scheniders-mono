// Store template: Tick («دقّة»), watches.
// One green wall in the afternoon sun. The opening is a watch that shows the
// real hour in Baghdad and turns by its crown; then a wrist to try each one
// on in its true size, and the hour as Babylon would have written it.

import { buildT4 } from "../t4/build";
import { generalPack } from "../content-packs/general";
import { watches } from "./trades";

const photo = (name: string) => `/example-products/looks/t5_dial/${name}.webp`;

export const dialTemplate = buildT4({
    id: "t5_dial",
    name_i18n: { en: "Tick", ar: "دقّة" },
    description_i18n: {
        en: "For watches and jewellery: a green wall in the sun, a watch that shows Baghdad's time and turns by its crown, and a wrist to see each size on.",
        ar: "للساعات والإكسسوارات: حايط أخضر بالشمس، ساعة على وقت بغداد تدوّرها من تاجها، وإيد تشوف عليها كل ساعة بحجمها.",
        ku: "بۆ کاتژمێر و ئێکسسوار: دیوارێکی سەوز لەبەر خۆر، کاتژمێرێک بە کاتی بەغدا کە بە تاجەکەی دەیسووڕێنیت، و دەستێک هەر قەبارەیەکی لەسەر ببینیت.",
    },
    brand_kit: {
        colors: {
            primary: "#0e4633",
            secondary: "#0b3527",
            accent: "#c8a15a",
            surface: "#efe9da",
            surface_alt: "#e2d9c4",
            ink: "#0b2a1f",
            success: "#1f6b3a",
            danger: "#a32b1c",
        },
        typography: { display: "Alexandria", body: "Alexandria", display_ar: "Alexandria", body_ar: "Alexandria", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    pack: generalPack,
    trade: watches,
    cardFact: "case_width",
    tagline: { ar: "ساعات تنلبس كل يوم.", en: "Watches for every day.", ku: "کاتژمێر بۆ هەموو ڕۆژێک." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "نحب الساعات، ونكتب قياس كل وحدة حتى تعرف شلون تطلع على إيدك قبل ما تطلب. تدفع كاش لما توصلك.",
            en: "We love watches, and we write the size of each one so you know how it will sit on your wrist before you order. You pay in cash when it arrives.",
            ku: "حەزمان لە کاتژمێرە، و قەبارەی هەر یەکێک دەنووسین تا پێش داواکردن بزانیت لەسەر دەستت چۆن دەبێت. کاتێک دەگات بە کاش پارە دەدەیت.",
        },
    },
    shopLabel: { ar: "شوف الساعات", en: "See the watches", ku: "کاتژمێرەکان ببینە" },
    aboutPhoto: photo("ask"),
    productPhoto: "portrait",
    productAfter: (s) => [s("big_facts"), s("wrist_ring")],
    catalogLine: { ar: "", en: "", ku: "" },
    quantityPrices: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("crown_dial"),
        grid({
            heading_i18n: { ar: "ساعات تنشاف", en: "Watches worth a look", ku: "کاتژمێری شایانی بینین" },
            query: { sort: "newest", limit: 10, sold_out_last: true },
            see_all_label_i18n: { ar: "كل الساعات", en: "All watches", ku: "هەموو کاتژمێرەکان" },
            see_all_href: "/products",
        }),
        s("wrist_ring"),
        s("minute_story"),
        s("photo_ask", {
            image_url: photo("ask"),
            image_wide_url: photo("ask-wide"),
            dark: true,
            words_top: true,
            heading_i18n: { ar: "محتار بين ثنين؟", en: "Torn between two?", ku: "لە نێوان دووان ماویتەوە؟" },
            body_i18n: undefined,
            button_label_i18n: { ar: "دزلنا صورة إيدك", en: "Send us your wrist", ku: "وێنەی دەستت بنێرە" },
            whatsapp_message_i18n: {
                ar: "مرحبا، محتار بين ساعتين. هاي صورة إيدي:",
                en: "Hi, I am torn between two watches. Here is my wrist:",
                ku: "سڵاو، لە نێوان دوو کاتژمێردا ماومەتەوە. ئەمە وێنەی دەستمە:",
            },
        }),
        s("cart_bar"),
    ],
});
