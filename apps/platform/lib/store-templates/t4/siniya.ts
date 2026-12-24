// Store template — Siniya («صينية»), sweets and food.
// A tray larger than the screen turns as the shopper scrolls, syrup runs
// down from the header, and every sweet is a plate with its price on a
// paper flag.

import { buildT4 } from "./build";
import { foodPack } from "../content-packs/food";

export const siniyaTemplate = buildT4({
    id: "t4_siniya",
    name_i18n: { en: "Siniya", ar: "صينية" },
    description_i18n: {
        en: "For sweets, pastry and food: a huge tray that turns as you scroll, round plates with the price on a little flag, and syrup dripping from the top.",
        ar: "للحلويات والمعجنات والأكل: صينية كبيرة تدور وإنت تنزل، صحون مدورة سعرها على علم صغير، وشيرة تنزل من فوق.",
        ku: "بۆ شیرینی و خواردن: سینییەکی گەورە کە لەگەڵ سکڕۆڵ دەسوڕێتەوە، قاپی خڕ کە نرخەکەیان لەسەر ئاڵایەکی بچووکە، و شیلە لە سەرەوە دەتکێت.",
    },
    brand_kit: {
        colors: {
            primary: "#3a1022",
            secondary: "#f2a71b",
            accent: "#c2330f",
            surface: "#c6d68f",
            surface_alt: "#e6efc4",
            ink: "#33101f",
            success: "#23613d",
            danger: "#a4231b",
        },
        typography: { display: "Baloo Bhaijaan 2", body: "Baloo Bhaijaan 2", display_ar: "Baloo Bhaijaan 2", body_ar: "Baloo Bhaijaan 2", scale: "comfortable" },
        shape: { radius: "pill", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    pack: foodPack,
    tagline: {
        ar: "حلويات توصلك للبيت، والدفع عند الاستلام.",
        en: "Sweets to your door, paid for when they arrive.",
        ku: "شیرینی دەگاتە ماڵەکەت، پارەدان لە کاتی وەرگرتن.",
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "محل حلويات يحب الصواني المليانة. اختار اللي تشتهيه، واسألنا إذا تريد كمية لمناسبة، والدفع كاش لما يوصلك.",
            en: "A sweets shop that likes its trays full. Pick what you fancy, ask us if you need a larger amount for an occasion, and pay in cash when it arrives.",
            ku: "فرۆشگایەکی شیرینی کە سینیی پڕی خۆش دەوێت. ئەوەی حەزت لێیە هەڵبژێرە، بۆ بڕی زیاتر پرسیارمان لێ بکە، و کاتێک دەگات بە کاش پارە بدە.",
        },
    },
    shopLabel: { ar: "شوف كل الحلويات", en: "See all the sweets", ku: "هەموو شیرینییەکان ببینە" },
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("sweet_tray_hero"),
        grid({
            query: { sort: "newest", limit: 8, sold_out_last: true },
            heading_i18n: { ar: "شنو تشتهي؟", en: "What do you fancy?", ku: "حەزت لە چییە؟" },
        }),
        s("drip_band"),
        s("drip_band", {
            heading_i18n: { ar: "علبة للخطار", en: "A box for guests", ku: "قوتوویەک بۆ میوان" },
            body_i18n: {
                ar: "رايح عزيمة أو عندك مناسبة؟ راسلنا بالعدد ونرتبها وياك.",
                en: "Going to a dinner or hosting one? Message us with the number and we plan it with you.",
                ku: "بۆ میوانداری یان بۆنە؟ ژمارەکەمان بۆ بنێرە و لەگەڵت ڕێکی دەخەین.",
            },
            image_url: "/example-products/looks/t4_siniya/box.webp",
            tone: "accent",
            edge: "scallop",
            photo_side: "end",
            cta_label_i18n: { ar: "شوف كل الحلويات", en: "See all the sweets", ku: "هەموو شیرینییەکان ببینە" },
        }),
        s("order_timeline", { tone: "light", heading_i18n: { ar: "شلون توصلك؟", en: "How it reaches you", ku: "چۆن دەگاتە لات؟" }, kicker_i18n: undefined }),
        s("cart_bar"),
    ],
});
