// =====================================================================
// Store template — Dugma («دكمة»), small gadgets
// =====================================================================
// The store opens on a vending machine that holds the shop's own products.
// The shopper presses a button and the box falls into the tray, with its
// price and the way to have it. Further down a paper note goes into a slot,
// and what that sum buys falls out.
//
// Honesty: the notes are plain paper with a sum on them, and the machine
// never decides for the shopper: it shows the shop's real products and prices.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { electronicsPack } from "../content-packs/electronics";
import type { Shelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { shopWords } from "../t6/shared";
import { setProduct, withShelves } from "./shared";

export const DUGMA_ID = "t8_dugma";

const s = makeSectionFactory(DUGMA_ID);
const SHELF = { ar: "كل شي بدكمة", en: "All at a press", ku: "هەموو بە دوگمەیەک" };
const SHELF_SUB = { ar: "أشياء صغيرة تسهّل يومك.", en: "Small things that make the day easier.", ku: "شتی بچووک کە ڕۆژەکەت ئاسانتر دەکەن." };
const MORE = { ar: "جرّب غير دكمة", en: "Press another one", ku: "دوگمەیەکی تر" };

const words = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "أجهزة صغيرة تسهّل يومك", en: "Small gadgets that make the day easier" },
    about: {
        ar: "متجر عراقي للأجهزة الصغيرة: للمطبخ وللغرفة وللجنطة. نجرّب القطعة قبل ما ننزلها، ونكتبلك شتسوي وشما تسوي. نأكد كل طلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi shop for small gadgets: for the kitchen, the bedroom and the bag. We try a piece before we list it, and write what it does and what it does not. We confirm every order with you, and you pay on delivery.",
    },
});
const SHELVES: Shelves = [
    ["for-kitchen", "للمطبخ", "For the kitchen"],
    ["for-room", "للغرفة", "For your room"],
    ["for-bag", "للجنطة", "For your bag"],
    ["for-clothes", "للملابس", "For clothes"],
    ["for-rest", "للراحة", "For rest"],
];
const adapt = (from: ContentPack): ContentPack => ({
    ...words(withShelves(from, SHELVES)),
    hero: { ...from.hero, cta_label_i18n: { ar: "شوف كل شي عدنا", en: "See everything" } },
    faq: [
        {
            q_i18n: { ar: "الجهاز يحتاج تطبيق؟", en: "Does the gadget need an app?" },
            a_i18n: {
                ar: "أغلبها لا، تضغط وتشتغل. اللي يحتاج تطبيق مثل الطابعة والساعة مكتوب بصفحته.",
                en: "Most do not: you press and they work. The ones that do, like the printer and the watch, say so on their page.",
            },
        },
        {
            q_i18n: { ar: "شلون ينشحن؟", en: "How does it charge?" },
            a_i18n: {
                ar: "نوع الفتحة ومدة الشحن مكتوبة بصفحة كل منتج. وإذا ما لكيتها راسلنا على واتساب.",
                en: "The port and the charging time are on each product's page. If you cannot find them, message us on WhatsApp.",
            },
        },
        ...electronicsPack.faq.slice(2),
    ],
});
const pack: ContentPack = adapt(electronicsPack);

export const dugmaTemplate: StoreTemplate = {
    id: DUGMA_ID,
    version: 1,
    name_i18n: { en: "Dugma", ar: "دكمة" },
    description_i18n: {
        en: "For small gadgets of every kind: a green vending machine with your own products in it. Shoppers press a button and the product falls, then feed a note and see what it buys.",
        ar: "للأجهزة الصغيرة من كل نوع: ماكينة بيع خضرة بيها منتجاتك. الزبون يضغط دكمة والمنتج يطيح، وبعدها يدخّل ورقة ويشوف شتجيبله.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#effff7",
            secondary: "#00291d",
            accent: "#7dffc0",
            surface: "#00684a",
            surface_alt: "#077654",
            ink: "#f3fff9",
            success: "#b4ffd6",
            danger: "#ffb3a1",
        },
        typography: { display: "Mada", body: "DM Sans", display_ar: "Mada", body_ar: "Cairo", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none", button_fill: "stand_out" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: DUGMA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: DUGMA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("press_drop"),
            lookGrid(s, DUGMA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("feed_note"),
            s("photo_ask", {
                dark: true,
                image_url: scene(DUGMA_ID, "ask"),
                image_wide_url: scene(DUGMA_ID, "ask-wide"),
                heading_i18n: { ar: "ما لكيته؟", en: "Didn't find it?", ku: "نەتدۆزییەوە؟" },
                body_i18n: { ar: "دزلنا صورته ونشوفلك إذا موجود.", en: "Send us its picture and we will see if we have it.", ku: "وێنەکەی بنێرە، سەیر دەکەین ئەگەر هەبێت." },
                button_label_i18n: { ar: "راسلنا واتساب", en: "Message us", ku: "لە واتسئاپ بۆمان بنووسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أدوّر على: ", en: "Hi, I am looking for: ", ku: "سڵاو، بۆ ئەمە دەگەڕێم: " },
            }),
        ],
        category: lookCategory(s, DUGMA_ID),
        product: setProduct(s, pack, { lookId: DUGMA_ID, frame: "slot", more_i18n: MORE }),
        ...lookCommerce(s, DUGMA_ID, pack),
        search: lookSearch(s, DUGMA_ID),
        ...storyPages(s, pack),
    },
};
