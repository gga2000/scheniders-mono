// =====================================================================
// Store template — Jidir («جدر»), kitchen things
// =====================================================================
// One cobalt kitchen in hard sun. A pot stands on the wall's edge with its
// lid hopping on the steam; the shopper lifts it and a dish comes up, with
// the thing it is cooked with under it. A gas knob sets the budget: the more
// it turns, the higher the flame and the sum. Prices hang on blue enamel
// plates, like the house numbers of a Baghdad street.
//
// Honesty: no material, size or safety is claimed but what the merchant
// writes on a product; a product stands under a dish only when he chose it
// or its own name says so; sums come from the shop's own prices.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { furniturePack } from "../content-packs/furniture";
import { generalPack } from "../content-packs/general";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "../t6/shared";
import { withShelves } from "./shelves";

export const JIDIR_ID = "t9_jidir";

const s = makeSectionFactory(JIDIR_ID);
const SHELF = { ar: "كل المطبخ", en: "The whole kitchen", ku: "هەموو چێشتخانە" };
const SHELF_SUB = { ar: "من الجدر للملعقة.", en: "From the pot to the spoon.", ku: "لە مەنجەڵەوە تا کەوچک." };
const MORE = { ar: "يكمّل مطبخك", en: "Goes with it", ku: "لەگەڵی دەگونجێت" };

const adapt = withShelves(
    [furniturePack],
    [
        ["pots", "جدور وطاوات", "Pots and pans"],
        ["plates", "مواعين", "Plates"],
        ["tea-coffee", "چاي وگهوة", "Tea and coffee"],
        ["knives-spoons", "سچاچين وملاعق", "Knives and spoons"],
        ["kitchen-machines", "أجهزة المطبخ", "Kitchen machines"],
    ],
    shopWords({
        shelf: SHELF,
        shelfSub: SHELF_SUB,
        more: MORE,
        tagline: { ar: "كلشي للمطبخ", en: "Everything for the kitchen", ku: "هەموو شتێک بۆ چێشتخانە" },
        about: {
            ar: "متجر عراقي لأغراض المطبخ: جدور وطاوات ومواعين وسچاچين وأجهزة. گوللنا شنو تطبخ ولكم نفر ونگوللك شنو تحتاج. نأكد كل طلب وياك، والدفع عند الاستلام.",
            en: "An Iraqi kitchen shop: pots, pans, plates, knives and machines. Tell us what you cook and for how many, and we will tell you what you need. We confirm every order with you, and you pay on delivery.",
        },
    }),
);
const pack: ContentPack = adapt(generalPack);

export const jidirTemplate: StoreTemplate = {
    id: JIDIR_ID,
    version: 1,
    name_i18n: { en: "Jidir", ar: "جدر" },
    description_i18n: {
        en: "For kitchen things: a steaming pot whose lid the shopper lifts and a dish comes up, a gas knob that raises the flame with the budget, and prices on blue enamel plates like Baghdad house numbers.",
        ar: "لأغراض المطبخ: جدر يطلع منه بخار والزبون يشيل غطاه وتطلع أكلة، وزر طباخ يعلّي النار ويا الميزانية، والأسعار على لوحات زرگ مثل أرقام بيوت بغداد.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#0b3fc0",
            secondary: "#071a55",
            accent: "#0b3fc0",
            surface: "#e9effd",
            surface_alt: "#d2defa",
            ink: "#071a55",
            success: "#17633a",
            danger: "#a8201a",
        },
        typography: { display: "Changa", body: "DM Sans", display_ar: "Changa", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: JIDIR_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: JIDIR_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("pot_lid"),
            lookGrid(s, JIDIR_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("stove_knob"),
            s("photo_ask", {
                dark: true,
                image_url: scene(JIDIR_ID, "ask"),
                image_wide_url: scene(JIDIR_ID, "ask-wide"),
                heading_i18n: { ar: "شنو ناقص مطبخك؟", en: "What is your kitchen missing?", ku: "چێشتخانەکەت چی کەمە؟" },
                body_i18n: { ar: "دزلنا صورته ونگوللك.", en: "Send us a photo of it and we will tell you.", ku: "وێنەکەیمان بۆ بنێرە و پێت دەڵێین." },
                button_label_i18n: { ar: "راسلنا واتساب", en: "Ask us on WhatsApp", ku: "لە واتساپ بۆمان بنووسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أدزلكم صورة مطبخي. شنو ناقصه؟", en: "Hi, here is a photo of my kitchen. What is it missing?", ku: "سڵاو، ئەمە وێنەی چێشتخانەکەمە. چی کەمە؟" },
            }),
        ],
        category: lookCategory(s, JIDIR_ID),
        product: sceneProduct(s, pack, { lookId: JIDIR_ID, scene: "enamel", more_i18n: MORE }),
        ...lookCommerce(s, JIDIR_ID, pack),
        search: lookSearch(s, JIDIR_ID),
        ...storyPages(s, pack),
    },
};
