// Store template: Paw («أليف»), pets.
// One violet room and the animals that live in it. The opening is a cat that
// purrs under the shopper's finger; then who lives at home, what they love,
// and how many days a bag of food lasts them.

import { buildT4 } from "../t4/build";
import { generalPack } from "../content-packs/general";
import { pets } from "./trades";

const photo = (name: string) => `/example-products/looks/t5_paw/${name}.webp`;
const door = (ar: string, en: string, ku: string, image: string, slug: string) => ({
    label_i18n: { ar, en, ku },
    href: `/categories/${slug}`,
    image_url: photo(image),
});

export const pawTemplate = buildT4({
    id: "t5_paw",
    name_i18n: { en: "Paw", ar: "أليف" },
    description_i18n: {
        en: "For pet shops: a cat that purrs when it is stroked, a door for each animal, and how many days a bag of food lasts, in paw prints.",
        ar: "لمتاجر الحيوانات: بزونة تخرخر من تمسّد عليها، باب لكل حيوان، وجيس الأكل شكد يوم يكفي بطبعات الرجل.",
        ku: "بۆ دوکانی ئاژەڵی ماڵی: پشیلەیەک کە دەستی پێدا بهێنیت خڕەخڕ دەکات، دەرگایەک بۆ هەر ئاژەڵێک، و کیسەی خۆراک چەند ڕۆژ بەش دەکات.",
    },
    brand_kit: {
        colors: {
            primary: "#ff8a1f",
            secondary: "#4e2aa8",
            accent: "#ffd23f",
            surface: "#f4eeff",
            surface_alt: "#e5d9ff",
            ink: "#2c0f66",
            success: "#1b6f48",
            danger: "#b91f3c",
        },
        typography: { display: "Playpen Sans Arabic", body: "Playpen Sans Arabic", display_ar: "Playpen Sans Arabic", body_ar: "Playpen Sans Arabic", scale: "comfortable" },
        shape: { radius: "pill", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "playful" },
    },
    pack: generalPack,
    trade: pets,
    tagline: { ar: "كل اللي يحتاجه، وشوية دلال.", en: "Everything they need, and a little spoiling.", ku: "هەموو ئەوەی پێویستیەتی، و کەمێک ناز." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "أكل ولعب وبيوت للي عايش وياك. احچيلنا عنه، عمره ووزنه وشنو يحب، ونختار وياك اللي يناسبه. تدفع كاش لما يوصلك.",
            en: "Food, toys and beds for the one who lives with you. Tell us about them, their age, their weight, what they like, and we choose with you. You pay in cash when it arrives.",
            ku: "خۆراک و یاری و ماڵ بۆ ئەوەی لەگەڵت دەژی. باسیمان بۆ بکە، تەمەن و کێش و ئەوەی حەزی لێیە، و پێکەوە هەڵدەبژێرین. کاتێک دەگات بە کاش پارە دەدەیت.",
        },
    },
    shopLabel: { ar: "شوف كل شي", en: "See everything", ku: "هەموو شتێک ببینە" },
    aboutPhoto: photo("cat"),
    productAfter: (s) => [s("big_facts"), s("feed_days")],
    catalogLine: { ar: "", en: "", ku: "" },
    quantityPrices: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("stroke_pet"),
        s("pet_doors", {
            items: [
                door("بزونة", "Cat", "پشیلە", "cat", "cats"),
                door("چلب", "Dog", "سەگ", "dog", "dogs"),
                door("طير", "Bird", "باڵندە", "bird", "birds"),
                door("سمچة", "Fish", "ماسی", "fish", "fish"),
            ],
        }),
        grid({
            heading_i18n: { ar: "اللي يحبوه", en: "What they love", ku: "ئەوەی حەزی لێیە" },
            query: { sort: "newest", limit: 10, sold_out_last: true },
            see_all_label_i18n: { ar: "شوف كل شي", en: "See everything", ku: "هەموو شتێک ببینە" },
            see_all_href: "/products",
        }),
        s("feed_days"),
        s("photo_ask", {
            image_url: photo("ask"),
            image_wide_url: photo("ask-wide"),
            dark: true,
            heading_i18n: { ar: "احچيلنا عنه", en: "Tell us about them", ku: "باسیمان بۆ بکە" },
            body_i18n: undefined,
            button_label_i18n: { ar: "احچي ويانا", en: "Talk to us", ku: "قسەمان لەگەڵ بکە" },
            whatsapp_message_i18n: {
                ar: "مرحبا، عندي حيوان بالبيت وأريد أعرف شنو يناسبه.",
                en: "Hi, I have a pet at home and want to know what suits them.",
                ku: "سڵاو، ئاژەڵێکی ماڵیم هەیە و دەمەوێت بزانم چی بۆی باشە.",
            },
        }),
        s("cart_bar"),
    ],
});
