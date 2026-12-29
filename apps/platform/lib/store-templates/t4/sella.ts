// Store template — Sella («سلة»), grocery.
// The market in full colour: one sunlit photo opens the shop with a field
// that takes a whole shopping list, each category is a room of one colour
// that slides over the last, and a dish brings its ingredients with it.

import { buildT4 } from "./build";
import { foodPack } from "../content-packs/food";
import { packShelves } from "../content-packs/shelves";

export const sellaTemplate = buildT4({
    id: "t4_sella",
    name_i18n: { en: "Sella", ar: "سلة" },
    description_i18n: {
        en: "For grocery and daily needs: large sunlit photos, every category in its own colour, and a field that turns a shopping list into a cart.",
        ar: "للبقالة والمسواك اليومي: صور كبيرة بضوء الشمس، كل قسم بلونه، وخانة تكتب بيها مسواكك وتصير سلة.",
        ku: "بۆ بەقاڵی و پێداویستی ڕۆژانە: وێنەی گەورە لەبەر خۆر، هەر بەشێک بە ڕەنگی خۆی، و خانەیەک لیستی بازاڕییەکەت دەکاتە سەبەتە.",
    },
    brand_kit: {
        colors: {
            primary: "#c23a08",
            secondary: "#ffb514",
            accent: "#ff7d0f",
            surface: "#fff8f0",
            surface_alt: "#ffe6cc",
            ink: "#3b0d10",
            success: "#2f6b2c",
            danger: "#b3231a",
        },
        typography: { display: "Rubik", body: "Rubik", display_ar: "Rubik", body_ar: "Rubik", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    // Each has its own photo among the aisles.
    pack: {
        ...foodPack,
        ...packShelves([
            ["produce", "خضرة وفواكه", "Fruit and vegetables"],
            ["dairy", "ألبان وبيض", "Dairy and eggs"],
            ["bread", "خبز وصمون", "Bread"],
            ["pantry", "مواد غذائية", "Pantry"],
            ["drinks", "مشروبات", "Drinks"],
            ["household", "منظفات", "Cleaning"],
        ]),
    },
    tagline: {
        ar: "مسواكك يوصلك للباب.",
        en: "Your shopping, brought to your door.",
        ku: "بازاڕییەکەت دەگاتە بەر دەرگا.",
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "أسواق الحي، بس بموبايلك. اكتب قائمتك وإحنا نجهزها، وتدفع كاش لما توصلك.",
            en: "The neighbourhood market, on your phone. Write your list, we pack it, and you pay in cash when it arrives.",
            ku: "بازاڕی گەڕەک، بەڵام لە مۆبایلەکەت. لیستەکەت بنووسە، ئێمە ئامادەی دەکەین، و کاتێک دەگات بە کاش پارە بدە.",
        },
    },
    aboutPhoto: "/example-products/looks/t4_sella/aisle-fresh.webp",
    shopLabel: { ar: "شوف كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
    showSearch: true,
    story_style: "panel",
    relatedCount: 4,
    productAfter: (s) => [s("dish_basket")],
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("basket_list"),
        s("market_aisles"),
        s("dish_basket"),
        grid({ heading_i18n: { ar: "وصل للسوق", en: "New in the market", ku: "نوێ لە بازاڕ" }, query: { sort: "newest", limit: 8, sold_out_last: true } }),
        s("cart_bar"),
    ],
});
