// =====================================================================
// Store template — Khusla («خصلة»), hair care
// =====================================================================
// Long hair hangs over the screen, a wooden comb comes down the middle and
// it parts, with the shop's word behind it. The shopper says how her hair is
// and it turns so. Everything is cut along one soft wave: the photos of a
// row, the edge of a product's sheet. Three products braid into one set.
//
// Honesty: nothing is said to grow, heal or repair hair; a product is only
// called good for a kind of hair by the merchant or by its own name. The
// words speak to a woman, as the beauty packs do.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { beautyPack } from "../content-packs/beauty";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "../t6/shared";
import { withShelves } from "./shelves";

export const KHUSLA_ID = "t9_khusla";

const s = makeSectionFactory(KHUSLA_ID);
const SHELF = { ar: "كلشي لشعرج", en: "All for your hair", ku: "هەموو بۆ قژت" };
const SHELF_SUB = { ar: "غسل، ترطيب، تسريح.", en: "Wash, soften, style.", ku: "شوشتن، نەرمکردن، ڕێکخستن." };
const MORE = { ar: "كمّلي وياه", en: "Goes with it", ku: "لەگەڵی دەگونجێت" };

const adapt = withShelves(
    [beautyPack],
    [
        ["hair-wash", "شامبو وبلسم", "Shampoo and conditioner"],
        ["hair-oils", "زيوت وسيروم", "Oils and serums"],
        ["hair-masks", "ماسكات", "Masks"],
        ["hair-dryers", "سشوارات", "Hair dryers"],
        ["combs-ties", "أمشاط وربطات", "Combs and hair ties"],
    ],
    shopWords({
        shelf: SHELF,
        shelfSub: SHELF_SUB,
        more: MORE,
        tagline: { ar: "كلشي لشعرج", en: "Everything for your hair", ku: "هەموو شتێک بۆ قژت" },
        about: {
            ar: "متجر عراقي لمنتجات الشعر: شامبو وزيوت وماسكات وأدوات تسريح. گوليلنا شعرج شلونه ونقترحلج شنو يناسبه. نأكد كل طلب وياج، والدفع عند الاستلام.",
            en: "An Iraqi hair care shop: shampoo, oils, masks and styling tools. Tell us how your hair is and we suggest what suits it. We confirm every order with you, and you pay on delivery.",
        },
    }),
);
const pack: ContentPack = adapt(beautyPack);

export const khuslaTemplate: StoreTemplate = {
    id: KHUSLA_ID,
    version: 1,
    name_i18n: { en: "Khusla", ar: "خصلة" },
    description_i18n: {
        en: "For hair care: long hair hangs over the screen and a comb parts it, it turns wavy or curly like the shopper's own, and three products braid into one set.",
        ar: "لمنتجات الشعر: شعر طويل يغطي الشاشة والمشط يفتحه، ويصير مموج لو كيرلي مثل شعر الزبونة، وثلاث منتجات تنجدل بطقم واحد.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#5c2a10",
            secondary: "#2c140a",
            accent: "#b5622b",
            surface: "#f9eddd",
            surface_alt: "#f0dcc3",
            ink: "#2c140a",
            success: "#2f6b34",
            danger: "#a52517",
        },
        typography: { display: "Vazirmatn", body: "DM Sans", display_ar: "Vazirmatn", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: KHUSLA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: KHUSLA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("hair_part"),
            lookGrid(s, KHUSLA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("braid_set"),
            s("photo_ask", {
                dark: true,
                image_url: scene(KHUSLA_ID, "ask"),
                image_wide_url: scene(KHUSLA_ID, "ask-wide"),
                heading_i18n: { ar: "محتارة شنو يناسبه؟", en: "Not sure what suits it?", ku: "نازانیت چی بۆی باشە؟" },
                body_i18n: { ar: "دزيلنا صورة شعرج ونقترحلج.", en: "Send us a photo of your hair and we will suggest something.", ku: "وێنەی قژتمان بۆ بنێرە و شتێکت بۆ پێشنیار دەکەین." },
                button_label_i18n: { ar: "راسلينا واتساب", en: "Ask us on WhatsApp", ku: "لە واتساپ بۆمان بنووسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أدزلكم صورة شعري. شنو يناسبه؟", en: "Hi, here is a photo of my hair. What would suit it?", ku: "سڵاو، ئەمە وێنەی قژمە. چی بۆی باشە؟" },
            }),
        ],
        category: lookCategory(s, KHUSLA_ID),
        product: sceneProduct(s, pack, { lookId: KHUSLA_ID, scene: "strand", more_i18n: MORE }),
        ...lookCommerce(s, KHUSLA_ID, pack),
        search: lookSearch(s, KHUSLA_ID),
        ...storyPages(s, pack),
    },
};
