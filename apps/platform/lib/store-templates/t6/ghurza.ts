// =====================================================================
// Store template — Ghurza («غرزة»), handmade things
// =====================================================================
// Linen in a wooden hoop on a turquoise table. The shopper types a name
// and watches it being sewn, in any of five yarns; every product is a
// photo stretched in a hoop of its own; and a tap on a ball of yarn knits
// a cloth in the colours the shopper wants to ask for.
//
// Honesty: the name and the colours are a picture and a question to the
// shop, never an order; nothing claims hours of work or a one-off piece.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { giftsPack } from "../content-packs/gifts";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "./shared";

export const GHURZA_ID = "t6_ghurza";

const s = makeSectionFactory(GHURZA_ID);
const SHELF = { ar: "كله شغل إيد", en: "All made by hand", ku: "هەمووی کاری دەستە" };
const SHELF_SUB = { ar: "من الحياكة للسيراميك.", en: "From crochet to ceramics." };
const MORE = { ar: "شغل يشبهها", en: "More like it", ku: "هاوشێوەی ئەمە" };

const adapt = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "شغل إيد من البيت لبيتك", en: "Handmade, from our home to yours" },
    about: {
        ar: "متجر عراقي لشغل الإيد: حياكة وتطريز ومكرمية وسيراميك. تريد لون ثاني لو اسم عليها؟ اسألنا قبل ما تطلب. نأكد كل طلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi shop for handmade things: crochet, embroidery, macrame and ceramics. Want another colour, or a name on it? Ask us before you order. We confirm every order with you, and you pay on delivery.",
    },
});
const pack: ContentPack = adapt(giftsPack);

export const ghurzaTemplate: StoreTemplate = {
    id: GHURZA_ID,
    version: 1,
    name_i18n: { en: "Ghurza", ar: "غرزة" },
    description_i18n: {
        en: "For handmade things: the shopper types a name and sees it sewn in a hoop, picks yarn colours and sees them knitted, and every product hangs in a wooden hoop.",
        ar: "لشغل الإيد: الزبون يكتب اسم ويشوفه مطرّز بالطارة، ويختار ألوان الخيط ويشوفها محبوكة، وكل منتج معلّگ بطارة خشب.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#c8321d",
            secondary: "#06303b",
            accent: "#02c5ba",
            surface: "#f3eee2",
            surface_alt: "#e7e0d0",
            ink: "#0b2a33",
            success: "#1f6f54",
            danger: "#a8180f",
        },
        typography: { display: "Playpen Sans Arabic", body: "DM Sans", display_ar: "Playpen Sans Arabic", body_ar: "Readex Pro", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: GHURZA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: GHURZA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("stitch_name"),
            lookGrid(s, GHURZA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("yarn_bands"),
            s("photo_ask", {
                dark: false,
                image_url: scene(GHURZA_ID, "ask"),
                image_wide_url: scene(GHURZA_ID, "ask-wide"),
                heading_i18n: { ar: "ببالك شي؟", en: "Got an idea?" },
                body_i18n: { ar: "دزلنا صورة أو فكرة ونگلك إذا نگدر نسويها.", en: "Send us a photo or an idea and we will tell you if we can make it." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، عندي فكرة لقطعة شغل إيد", en: "Hi, I have an idea for a handmade piece" },
            }),
        ],
        category: lookCategory(s, GHURZA_ID),
        product: sceneProduct(s, pack, { lookId: GHURZA_ID, scene: "thread", more_i18n: MORE }),
        ...lookCommerce(s, GHURZA_ID, pack),
        search: lookSearch(s, GHURZA_ID),
        ...storyPages(s, pack),
    },
};
