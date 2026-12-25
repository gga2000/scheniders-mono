// Store template: Fresh («نعيماً»), men's grooming.
// A man with a face full of foam, and a razor in the shopper's hand. The
// shave ends in what an Iraqi barber says: «نعيماً». Then the beard: from a
// day's stubble to an Assyrian king's, each length with what it needs.

import { buildT4 } from "../t4/build";
import { generalPack } from "../content-packs/general";
import { grooming } from "./trades";

const photo = (name: string) => `/example-products/looks/t5_foam/${name}.webp`;

export const foamTemplate = buildT4({
    id: "t5_foam",
    name_i18n: { en: "Fresh", ar: "نعيماً" },
    description_i18n: {
        en: "For men's grooming: the shopper shaves a face full of foam with a finger, finds what suits the length of his beard, and every page ends in foam.",
        ar: "للعناية الرجالية: الزبون يحلق وجه مليان رغوة بإصبعه، يلكه اللي يناسب طول لحيته، وكل صفحة تنتهي برغوة.",
        ku: "بۆ جوانکاری پیاوان: کڕیار بە پەنجەی ڕوویەکی پڕ لە کەف دەتاشێت، ئەوەی بۆ درێژی ڕیشی دەگونجێت دەدۆزێتەوە، و هەر پەڕەیەک بە کەف کۆتایی دێت.",
    },
    brand_kit: {
        colors: {
            primary: "#f5fbff",
            secondary: "#04324f",
            accent: "#7cc7ee",
            surface: "#003a61",
            surface_alt: "#0b4b77",
            ink: "#ffffff",
            success: "#86e0b0",
            danger: "#ffab9e",
        },
        typography: { display: "Beiruti", body: "Beiruti", display_ar: "Beiruti", body_ar: "Beiruti", scale: "comfortable" },
        shape: { radius: "pill", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    pack: generalPack,
    trade: grooming,
    tagline: { ar: "حلاقة الحلاق، بحمام البيت.", en: "A barber's shave, in your own bathroom.", ku: "تاشینی سەرتاش، لە گەرماوی ماڵەوە." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "عدّة الحلاقة واللحية للي يحب يسويها بإيده. اسألنا شنو تحتاج وشلون تستعمله، وتدفع كاش لما توصلك.",
            en: "Shaving and beard gear for men who like to do it themselves. Ask us what you need and how to use it. You pay in cash when it arrives.",
            ku: "کەرەستەی تاشین و ڕیش بۆ ئەوانەی حەزیان لێیە خۆیان بیکەن. لێمان بپرسە چیت پێویستە و چۆن بەکاری بهێنیت. کاتێک دەگات بە کاش پارە دەدەیت.",
        },
    },
    shopLabel: { ar: "شوف العدّة", en: "See the kit", ku: "کەرەستەکان ببینە" },
    aboutPhoto: photo("towel"),
    productAfter: (s) => [s("big_facts")],
    catalogLine: { ar: "", en: "", ku: "" },
    quantityPrices: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("foam_shave"),
        s("beard_length"),
        grid({
            heading_i18n: { ar: "العدّة", en: "The kit", ku: "کەرەستەکان" },
            query: { sort: "newest", limit: 10, sold_out_last: true },
            see_all_label_i18n: { ar: "كل العدّة", en: "The whole kit", ku: "هەموو کەرەستەکان" },
            see_all_href: "/products",
        }),
        s("photo_ask", {
            image_url: photo("towel"),
            image_wide_url: photo("towel-wide"),
            dark: true,
            heading_i18n: { ar: "أول مرة تحلق بالموس؟", en: "First time with a razor?", ku: "یەکەم جارە بە گوێزان دەتاشیت؟" },
            body_i18n: undefined,
            button_label_i18n: { ar: "اسألنا ونعلمك", en: "Ask us, we will teach you", ku: "بپرسە، فێرت دەکەین" },
            whatsapp_message_i18n: {
                ar: "مرحبا، أول مرة أحلق بالموس. شنو أحتاج؟",
                en: "Hi, it is my first time with a safety razor. What do I need?",
                ku: "سڵاو، یەکەم جارمە بە گوێزان بتاشم. چیم پێویستە؟",
            },
        }),
        s("cart_bar"),
    ],
});
