// Store template: Glance («نظرة»), eyewear.
// Noon on a white wall, too bright to look at, until the shopper pulls the
// glasses over it. Then four lenses, each with its own light, and a way to
// find a size from the numbers inside an old pair.
//
// Honesty: nothing here speaks of eyesight, protection or a prescription's
// result; the shop answers those itself.

import { buildT4 } from "../t4/build";
import { generalPack } from "../content-packs/general";
import { eyewear } from "./trades";

const photo = (name: string) => `/example-products/looks/t5_lens/${name}.webp`;

export const lensTemplate = buildT4({
    id: "t5_lens",
    name_i18n: { en: "Glance", ar: "نظرة" },
    description_i18n: {
        en: "For eyewear: a wall in blinding sun and a pair of glasses the shopper moves over it, lenses that change the light, and sizes read from an old pair.",
        ar: "للنظارات: حايط بشمس تعمي ونظارة يحركها الزبون عليه، عدسات تغيّر الجو، ومقاس ينقرا من ذراع نظارته القديمة.",
        ku: "بۆ چاویلکە: دیوارێک لەبەر خۆرێکی بەهێز و چاویلکەیەک کڕیار بەسەریدا دەیجووڵێنێت، هاوێنەی ڕووناکی دەگۆڕن، و قەبارە لە چاویلکە کۆنەکەوە.",
    },
    brand_kit: {
        colors: {
            primary: "#15130f",
            secondary: "#f7f2e8",
            accent: "#ffb84d",
            surface: "#f3efe6",
            surface_alt: "#e7decb",
            ink: "#15130f",
            success: "#2b6a3d",
            danger: "#b3261e",
        },
        typography: { display: "Readex Pro", body: "Readex Pro", display_ar: "Readex Pro", body_ar: "Readex Pro", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    pack: generalPack,
    trade: eyewear,
    cardFact: "frame_size",
    tagline: { ar: "نظارات تليق لوجهك.", en: "Glasses that suit your face.", ku: "چاویلکەی گونجاو بۆ ڕووخسارت." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "نظارات للشمس وللوجه، ومقاس كل وحدة مكتوب عليها. إذا محتار دزلنا صورتك ونختار وياك، وتدفع كاش لما توصلك.",
            en: "Glasses for the sun and for your face, each with its size written on it. Not sure? Send us your photo and we choose with you. You pay in cash when they arrive.",
            ku: "چاویلکە بۆ خۆر و بۆ ڕووخسار، قەبارەی هەر یەکێک لەسەری نووسراوە. دڵنیا نیت؟ وێنەکەت بنێرە و پێکەوە هەڵدەبژێرین. کاتێک دەگات بە کاش پارە دەدەیت.",
        },
    },
    shopLabel: { ar: "شوف النظارات", en: "See the glasses", ku: "چاویلکەکان ببینە" },
    aboutPhoto: photo("ask"),
    relatedCount: 4,
    productAfter: (s) => [s("big_facts"), s("frame_numbers")],
    catalogLine: { ar: "", en: "", ku: "" },
    quantityPrices: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("sun_glasses"),
        s("lens_colours"),
        grid({
            heading_i18n: { ar: "النظارات", en: "The glasses", ku: "چاویلکەکان" },
            query: { sort: "newest", limit: 8, sold_out_last: true },
            see_all_label_i18n: { ar: "كل النظارات", en: "All glasses", ku: "هەموو چاویلکەکان" },
            see_all_href: "/products",
        }),
        s("frame_numbers"),
        s("photo_ask", {
            image_url: photo("ask"),
            image_wide_url: photo("ask-wide"),
            dark: false,
            heading_i18n: { ar: "عندك وصفة طبيب؟", en: "Have a prescription?", ku: "ڕەچەتەی پزیشکت هەیە؟" },
            body_i18n: undefined,
            button_label_i18n: { ar: "دزها ونگلك شنو يناسبها", en: "Send it and we tell you what fits", ku: "بینێرە و پێت دەڵێین چی دەگونجێت" },
            whatsapp_message_i18n: {
                ar: "مرحبا، عندي وصفة نظارة. يا إطار يناسبها؟",
                en: "Hi, I have a prescription for glasses. Which frame fits it?",
                ku: "سڵاو، ڕەچەتەی چاویلکەم هەیە. کام چوارچێوە دەگونجێت؟",
            },
        }),
        s("cart_bar"),
    ],
});
