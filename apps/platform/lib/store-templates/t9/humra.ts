// =====================================================================
// Store template — Humra («حمرة»), makeup
// =====================================================================
// One red wall and a lipstick as large as a hand. It writes the word by
// itself, then the shopper draws with it, and every shade she taps colours
// the whole wall. Under the products the shop's own shades are swiped on a
// forearm in three skin tones.
//
// Honesty: every swipe is a colour of a real product; the page says that a
// colour on a screen is only near; nothing is said to be original, safe or
// good for the skin. The words speak to a woman, as the makeup packs do.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { beautyPack } from "../content-packs/beauty";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "../t6/shared";
import { withShelves } from "./shelves";

export const HUMRA_ID = "t9_humra";

const s = makeSectionFactory(HUMRA_ID);
const SHELF = { ar: "كل المكياج", en: "All the makeup", ku: "هەموو مکیاجەکان" };
const SHELF_SUB = { ar: "بدرجاته، من الفاتح للغامق.", en: "In every shade, from light to deep.", ku: "بە هەموو پلەکانی، لە کاڵەوە بۆ تۆخ." };
const MORE = { ar: "ينحط وياه", en: "Goes with it", ku: "لەگەڵی دەگونجێت" };

const adapt = withShelves(
    [beautyPack],
    [
        ["lips", "شفايف", "Lips"],
        ["eyes", "عيون", "Eyes"],
        ["face", "وجه", "Face"],
        ["cheeks", "خدود", "Cheeks"],
        ["brushes", "فرش", "Brushes"],
    ],
    shopWords({
        shelf: SHELF,
        shelfSub: SHELF_SUB,
        more: MORE,
        tagline: { ar: "مكياج بدرجات تلوگلج", en: "Makeup in shades that suit you", ku: "مکیاج بەو پلانەی لێت دێن" },
        about: {
            ar: "متجر عراقي للمكياج. كل منتج بدرجاته، وتشوفين الدرجة على ايد مثل ايدج قبل ما تختارين. محتارة بين درجتين؟ راسلينا. نأكد كل طلب وياج، والدفع عند الاستلام.",
            en: "An Iraqi makeup shop. Every product comes in its shades, and you can see a shade on a hand like yours before you choose. Between two shades? Message us. We confirm every order with you, and you pay on delivery.",
        },
    }),
);
const pack: ContentPack = adapt(beautyPack);

export const humraTemplate: StoreTemplate = {
    id: HUMRA_ID,
    version: 1,
    name_i18n: { en: "Humra", ar: "حمرة" },
    description_i18n: {
        en: "For makeup: a big lipstick writes your word on a red wall and the shopper draws with it, every shade colours the whole wall, and your real shades are swiped on a hand in three skin tones.",
        ar: "للمكياج: حمرة چبيرة تكتب كلمتك على حايط أحمر والزبونة ترسم بيها، وكل درجة تلوّن الحايط كله، ودرجات منتجاتك ممسوحة على إيد بثلاث درجات بشرة.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#b50f26",
            secondary: "#3a0610",
            accent: "#c8102a",
            surface: "#fff3ee",
            surface_alt: "#ffe1d9",
            ink: "#33060e",
            success: "#1d6b3a",
            danger: "#a5101e",
        },
        typography: { display: "Lemonada", body: "DM Sans", display_ar: "Lemonada", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: HUMRA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: HUMRA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("lipstick_wall"),
            lookGrid(s, HUMRA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("hand_swatch"),
            s("photo_ask", {
                dark: true,
                image_url: scene(HUMRA_ID, "ask"),
                image_wide_url: scene(HUMRA_ID, "ask-wide"),
                heading_i18n: { ar: "محتارة بالدرجة؟", en: "Which shade is yours?", ku: "کام پلە هی تۆیە؟" },
                body_i18n: { ar: "دزيلنا صورة الدرجة اللي بجنطتج ونگلج شنو يشبهها.", en: "Send us a photo of the shade you use and we will tell you what is close to it.", ku: "وێنەی ئەو پلەیەی بەکاری دەهێنیت بۆمان بنێرە و پێت دەڵێین چی لێی نزیکە." },
                button_label_i18n: { ar: "راسلينا واتساب", en: "Ask us on WhatsApp", ku: "لە واتساپ بۆمان بنووسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أدزلكم صورة درجتي. شنو يشبهها عدكم؟", en: "Hi, here is a photo of my shade. What do you have close to it?", ku: "سڵاو، ئەمە وێنەی پلەکەمە. چیتان هەیە لێی نزیک بێت؟" },
            }),
        ],
        category: lookCategory(s, HUMRA_ID),
        product: sceneProduct(s, pack, { lookId: HUMRA_ID, scene: "rouge", more_i18n: MORE, between: [s("hand_swatch")] }),
        ...lookCommerce(s, HUMRA_ID, pack),
        search: lookSearch(s, HUMRA_ID),
        ...storyPages(s, pack),
    },
};
