// Store template — Sella («سلة»), grocery.
// The shopper writes their list on paper and every line finds its product;
// the categories are shelves with yellow price labels, and the page ends in
// a till receipt.

import { buildT4 } from "./build";
import { foodPack } from "../content-packs/food";

export const sellaTemplate = buildT4({
    id: "t4_sella",
    name_i18n: { en: "Sella", ar: "سلة" },
    description_i18n: {
        en: "For grocery and daily needs: the shopper writes a shopping list and it fills the cart, categories are shelves with yellow labels, search stays on top.",
        ar: "للبقالة والمسواك اليومي: الزبون يكتب قائمته وتصير سلة، الأقسام رفوف بليبلات صفرة، والبحث دائماً فوق.",
        ku: "بۆ بەقاڵی و پێداویستی ڕۆژانە: کڕیار لیستەکەی دەنووسێت و دەبێتە سەبەتە، بەشەکان ڕەفەن بە لەیبڵی زەرد، و گەڕان هەمیشە لە سەرەوەیە.",
    },
    brand_kit: {
        colors: {
            primary: "#0b6b3a",
            secondary: "#ffd60a",
            accent: "#d92b1c",
            surface: "#fefffd",
            surface_alt: "#eef3e8",
            ink: "#12241a",
            success: "#0b6b3a",
            danger: "#b3231a",
        },
        typography: { display: "Rubik", body: "Rubik", display_ar: "Rubik", body_ar: "Rubik", scale: "compact" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    pack: foodPack,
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
    shopLabel: { ar: "شوف كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
    showSearch: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("basket_list"),
        s("market_shelves"),
        grid({ heading_i18n: { ar: "وصل للسوق", en: "New in the market", ku: "نوێ لە بازاڕ" } }),
        s("cart_bar"),
    ],
});
