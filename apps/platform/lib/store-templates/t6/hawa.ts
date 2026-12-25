// =====================================================================
// Store template — Hawa («هوا»), bikes and scooters
// =====================================================================
// Black bikes against a lime wall in hard sun, and asphalt under them. The
// shopper holds a button and rides: the wheels turn, the wall goes by and
// the products pass as posters. Further down they roll a wheel along the
// ground until it fits their height, and see the bikes that come in it.
//
// Honesty: the speed on the button belongs to the drawing, not to a
// product; a bike is offered for a height only when its own name or sizes
// say which wheel it has; nothing is said about safety or range.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { generalPack } from "../content-packs/general";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "./shared";

export const HAWA_ID = "t6_hawa";

const s = makeSectionFactory(HAWA_ID);
const SHELF = { ar: "كلشي للطريق", en: "All for the road", ku: "هەموو شت بۆ ڕێگا" };
const SHELF_SUB = { ar: "بايسكلات وسكوترات وعدّتها.", en: "Bikes, scooters and what goes with them." };
const MORE = { ar: "وياه بالطريق", en: "Along for the ride", ku: "لەگەڵی لە ڕێگا" };

const adapt = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "بايسكلات وسكوترات لكل البيت", en: "Bikes and scooters for the whole house" },
    about: {
        ar: "متجر عراقي للبايسكلات والسكوترات. مو متأكد من القياس؟ دزلنا طولك ونگلك أي عجل يناسبك. نأكد كل طلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi shop for bikes and scooters. Not sure about the size? Send us your height and we will tell you which wheel suits you. We confirm every order with you, and you pay on delivery.",
    },
});
const pack: ContentPack = adapt(generalPack);

export const hawaTemplate: StoreTemplate = {
    id: HAWA_ID,
    version: 1,
    name_i18n: { en: "Hawa", ar: "هوا" },
    description_i18n: {
        en: "For bikes and scooters: the shopper holds a button and rides along a lime wall while the products pass, then rolls a wheel to find the size for their height.",
        ar: "للبايسكلات والسكوترات: الزبون يدوس الزر ويمشي يم حايط ليموني والمنتجات تمر گدامه، وبعدها يدحرج العجلة حتى يلگي قياسه على طوله.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#11140a",
            secondary: "#23281a",
            accent: "#c2d300",
            surface: "#f8fae6",
            surface_alt: "#e8edbb",
            ink: "#14180b",
            success: "#1d6b3a",
            danger: "#a5261e",
        },
        typography: { display: "Alexandria", body: "DM Sans", display_ar: "Alexandria", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "sharp", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: HAWA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: HAWA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("hold_ride"),
            // Seven fall evenly on a phone and on a computer.
            lookGrid(s, HAWA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB, query: { sort: "bestsellers", limit: 7, sold_out_last: true } }),
            s("wheel_size"),
            s("photo_ask", {
                dark: false,
                image_url: scene(HAWA_ID, "ask"),
                image_wide_url: scene(HAWA_ID, "ask-wide"),
                heading_i18n: { ar: "خربان؟", en: "Something broken?" },
                body_i18n: { ar: "دزلنا صورته ونگلك شنو يريد.", en: "Send us a photo and we will tell you what it needs." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أدزلكم صورة البايسكل. شنو يريد؟", en: "Hi, here is a photo of my bike. What does it need?" },
            }),
        ],
        category: lookCategory(s, HAWA_ID),
        product: sceneProduct(s, pack, { lookId: HAWA_ID, scene: "ride", more_i18n: MORE }),
        ...lookCommerce(s, HAWA_ID, pack),
        search: lookSearch(s, HAWA_ID),
        ...storyPages(s, pack),
    },
};
