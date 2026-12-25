// =====================================================================
// Store template — Sandana («سندانة»), plants
// =====================================================================
// One pink wall in hard sun. The shopper waters a pot of bare soil and a
// jasmine really grows in it, in front of the word painted on the wall;
// the products stand along the same wall on one ledge; and the light on
// it changes to the place where the plant will live.
//
// Honesty: the growing clip is a picture, no time to grow is named; a
// plant is only put in a light by the merchant or by its own name; nothing
// promises that a plant will live.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { generalPack } from "../content-packs/general";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "./shared";

export const SANDANA_ID = "t6_sandana";

const s = makeSectionFactory(SANDANA_ID);
const SHELF = { ar: "كل الزرع", en: "Every plant", ku: "هەموو ڕووەکەکان" };
const SHELF_SUB = { ar: "وسنادينها وعدّتها.", en: "And the pots and tools they need." };
const MORE = { ar: "يمها عالحايط", en: "On the same wall", ku: "لە هەمان دیوار" };

const adapt = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "زرع وسنادين لبيتك", en: "Plants and pots for your home" },
    about: {
        ar: "متجر عراقي للزرع والسنادين. كل نبتة نكتبلك وياها شكد تريد شمس وشكد تريد ماي. محتار؟ دزلنا صورة المكان ونگلك شنو ينفعله. نأكد كل طلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi shop for plants and pots. Every plant says how much sun and how much water it wants. Not sure? Send us a photo of the spot and we will tell you what suits it. We confirm every order with you, and you pay on delivery.",
    },
});
const pack: ContentPack = adapt(generalPack);

export const sandanaTemplate: StoreTemplate = {
    id: SANDANA_ID,
    version: 1,
    name_i18n: { en: "Sandana", ar: "سندانة" },
    description_i18n: {
        en: "For plants: the shopper waters a pot and the plant really grows until it flowers, the products stand along one sunny pink wall, and the light changes to where the plant will live.",
        ar: "للزرع: الزبون يسقي السندانة والنبتة تكبر گدامه لحد ما تفتح، والمنتجات واگفة على حايط وردي بالشمس، والضوه يتغير حسب المكان اللي يخليها بيه.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#c01c58",
            secondary: "#43081f",
            accent: "#ee5a8b",
            surface: "#ffeef2",
            surface_alt: "#ffd9e4",
            ink: "#3a0a1e",
            success: "#1d6b3a",
            danger: "#a5101e",
        },
        typography: { display: "Marhey", body: "DM Sans", display_ar: "Marhey", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: SANDANA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: SANDANA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("water_grow"),
            lookGrid(s, SANDANA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("light_spots"),
            s("photo_ask", {
                dark: true,
                image_url: scene(SANDANA_ID, "ask"),
                image_wide_url: scene(SANDANA_ID, "ask-wide"),
                heading_i18n: { ar: "ورقها اصفر؟", en: "Yellow leaves?" },
                body_i18n: { ar: "دزلنا صورتها ونگلك شنو ناقصها.", en: "Send us a photo and we will tell you what it needs." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أدزلكم صورة نبتتي. شنو بيها؟", en: "Hi, here is a photo of my plant. What does it need?" },
            }),
        ],
        category: lookCategory(s, SANDANA_ID),
        product: sceneProduct(s, pack, { lookId: SANDANA_ID, scene: "garden", more_i18n: MORE }),
        ...lookCommerce(s, SANDANA_ID, pack),
        search: lookSearch(s, SANDANA_ID),
        ...storyPages(s, pack),
    },
};
