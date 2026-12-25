// =====================================================================
// Store template — Kashta («كشتة»), camping trips
// =====================================================================
// One camp in the desert, and the scroll is the night: sunset, the fire,
// the stars, the morning's tea, each with the thing the shop sells for it.
// Further down the packing list lights a lantern one thing at a time.
//
// Honesty: a product stands in an hour only by the merchant's hand or its
// own name; the clock is the scene's, not a delivery time; nothing is said
// about weather, water or fire safety.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { generalPack } from "../content-packs/general";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "./shared";

export const KASHTA_ID = "t6_kashta";

const s = makeSectionFactory(KASHTA_ID);
const SHELF = { ar: "عدة الكشتة", en: "The camp kit", ku: "کەلوپەلی گەشت" };
const SHELF_SUB = { ar: "كلشي من الخيمة لاستكان الچاي.", en: "Everything from the tent to the tea glass." };
const MORE = { ar: "خذ وياك هم", en: "Take these too", ku: "ئەمانەش لەگەڵ خۆت ببە" };

const adapt = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "عدة السفرات والبر", en: "Gear for trips and the desert" },
    about: {
        ar: "متجر عراقي لعدة السفرات والبر. گلنا شكد عددكم ووين رايحين، ونرتبلكم اللي تحتاجوه. نأكد كل طلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi shop for trips and the desert. Tell us how many you are and where you are going, and we will put together what you need. We confirm every order with you, and you pay on delivery.",
    },
});
const pack: ContentPack = adapt(generalPack);

export const kashtaTemplate: StoreTemplate = {
    id: KASHTA_ID,
    version: 1,
    name_i18n: { en: "Kashta", ar: "كشتة" },
    description_i18n: {
        en: "For camping and trips: one desert camp from sunset to morning that moves with the scroll, and a packing list that lights a lantern.",
        ar: "لعدة السفرات والبر: مخيم واحد من المغرب للصبح يمشي ويا النزول، وقائمة أغراض تضوي الفانوس.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#101a52",
            secondary: "#2a1533",
            accent: "#ff9a3d",
            surface: "#fdeedd",
            surface_alt: "#f7dbc1",
            ink: "#2a1533",
            success: "#1f6b46",
            danger: "#a3242a",
        },
        typography: { display: "Beiruti", body: "DM Sans", display_ar: "Beiruti", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "rounded", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: KASHTA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: KASHTA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("camp_hours"),
            lookGrid(s, KASHTA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB, query: { sort: "bestsellers", limit: 8, sold_out_last: true } }),
            s("pack_list"),
            s("photo_ask", {
                dark: false,
                image_url: scene(KASHTA_ID, "ask"),
                image_wide_url: scene(KASHTA_ID, "ask-wide"),
                heading_i18n: { ar: "وين الكشتة؟", en: "Where to?" },
                body_i18n: { ar: "گلنا شكد عددكم ووين رايحين، ونرتبلكم العدة.", en: "Tell us how many you are and where you are going, and we will put the kit together." },
                button_label_i18n: { ar: "رتبولي العدة", en: "Put my kit together" },
                whatsapp_message_i18n: { ar: "مرحبا، نريد نكشت. عددنا وين رايحين:", en: "Hi, we are going camping. How many we are and where:" },
            }),
        ],
        category: lookCategory(s, KASHTA_ID),
        product: sceneProduct(s, pack, { lookId: KASHTA_ID, scene: "camp", more_i18n: MORE }),
        ...lookCommerce(s, KASHTA_ID, pack),
        search: lookSearch(s, KASHTA_ID),
        ...storyPages(s, pack),
    },
};
