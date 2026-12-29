// Store template: Wrist («معصم»), watches.
// One wrist, one colour from the wall to the sleeve to the strap. The shopper
// turns it and it comes back with another watch, in another colour. Then four
// hands go up to «who wants a watch?», and each gets two that suit it.

import { buildT4 } from "../t4/build";
import { watches } from "./trades";

const photo = (name: string) => `/example-products/looks/t5_misam/${name}.webp`;

export const misamTemplate = buildT4({
    id: "t5_misam",
    name_i18n: { en: "Wrist", ar: "معصم" },
    description_i18n: {
        en: "For watches: a wrist the shopper turns with a finger and it comes back with another watch in another colour, four hands that go up when you ask who wants one, and a shelf of joined colours with each watch's width drawn on it.",
        ar: "للساعات: إيد يديرها الزبون بإصبعه وترجع بساعة ولون ثاني، وأربع إيدين ترتفع من تسأل منو يريد ساعة، ورف ألوان لازگة ببعضها مرسوم عليه عرض كل ساعة.",
        ku: "بۆ کاتژمێر: مەچەکێک کە کڕیار بە پەنجە دەیسوڕێنێت و بە کاتژمێر و ڕەنگێکی تر دەگەڕێتەوە، چوار دەست کە بەرز دەبنەوە کاتێک دەپرسیت کێ کاتژمێری دەوێت، و ڕەفەیەکی ڕەنگاوڕەنگ کە پانی هەر کاتژمێرێکی لەسەر کێشراوە.",
    },
    brand_kit: {
        colors: {
            primary: "#8a1f2d",
            secondary: "#6d3535",
            accent: "#b8863b",
            surface: "#efe6d6",
            surface_alt: "#e3d6c0",
            ink: "#231713",
            success: "#22683f",
            danger: "#a3231f",
        },
        typography: { display: "Alexandria", body: "Alexandria", display_ar: "Alexandria", body_ar: "Alexandria", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    pack: watches,
    nearest: "fashion",
    tagline: { ar: "ساعة لكل إيد.", en: "A watch for every wrist.", ku: "کاتژمێرێک بۆ هەر مەچەکێک." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "نختار الساعة مثل ما تختار ملابسك: لونها، سيرها وشلون تگعد على الإيد. نكتب عرض كل وحدة بالملم حتى تعرف حجمها قبل ما تطلب، وتدفع كاش لما توصلك.",
            en: "We choose a watch the way you choose what to wear: its colour, its strap and how it sits on the wrist. We write the width of each one in millimetres, so you know its size before you order, and you pay in cash when it arrives.",
            ku: "کاتژمێر وەک جلوبەرگ هەڵدەبژێرین: ڕەنگی، قایشەکەی و چۆن لەسەر مەچەک دادەنیشێت. پانی هەر یەکێک بە میلیمەتر دەنووسین تا پێش داواکردن قەبارەکەی بزانیت، و کاتێک دەگات بە کاش پارە دەدەیت.",
        },
    },
    shopLabel: { ar: "شوف الساعات", en: "See the watches", ku: "کاتژمێرەکان ببینە" },
    aboutPhoto: photo("ask-wide"),
    productAfter: (s) => [s("big_facts")],
    catalogLine: { ar: "", en: "", ku: "" },
    quantityPrices: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("turn_wrist"),
        grid({
            heading_i18n: { ar: "لون على لون", en: "Colour on colour", ku: "ڕەنگ لەسەر ڕەنگ" },
            query: { sort: "newest", limit: 10, sold_out_last: true },
            see_all_label_i18n: { ar: "كل الساعات", en: "All watches", ku: "هەموو کاتژمێرەکان" },
            see_all_href: "/products",
        }),
        s("who_wants"),
        s("photo_ask", {
            image_url: photo("ask"),
            image_wide_url: photo("ask-wide"),
            dark: true,
            heading_i18n: { ar: "محتار بين ثنين؟", en: "Torn between two?", ku: "لە نێوان دووان دوودڵیت؟" },
            body_i18n: undefined,
            button_label_i18n: { ar: "دزلنا صورة إيدك", en: "Send us a photo of your wrist", ku: "وێنەی مەچەکت بۆ بنێرە" },
            whatsapp_message_i18n: {
                ar: "مرحبا، محتار بين ساعتين. أدزلكم صورة إيدي تساعدوني؟",
                en: "Hi, I am torn between two watches. If I send a photo of my wrist, can you help?",
                ku: "سڵاو، لە نێوان دوو کاتژمێر دوودڵم. ئەگەر وێنەی مەچەکم بنێرم، یارمەتیم دەدەن؟",
            },
        }),
        s("cart_bar"),
    ],
});
