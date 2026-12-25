// =====================================================================
// Store template — Janta («جنطة»), bags and accessories
// =====================================================================
// The shop is a yellow leather bag. Its first screen is shut with a brass
// zip that really runs under the shopper's finger, tooth by tooth, and one
// of the shop's own pieces stands inside. Every photo on the shelf carries a
// leather handle, and the small things hang swinging from a strap.
//
// Honesty: nothing is called real leather, original or guaranteed but what
// the merchant writes on his own product.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { generalPack } from "../content-packs/general";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "../t6/shared";
import { withShelves } from "./shelves";

export const JANTA_ID = "t9_janta";

const s = makeSectionFactory(JANTA_ID);
const SHELF = { ar: "جنط وأكثر", en: "Bags and more", ku: "جانتا و زیاتر" };
const SHELF_SUB = { ar: "للدوام والطلعة.", en: "For work and for going out.", ku: "بۆ کار و بۆ دەرچوون." };
const MORE = { ar: "تلبگ وياها", en: "Goes well with it", ku: "لەگەڵی دەگونجێت" };

const adapt = withShelves(
    [fashionPack],
    [
        ["handbags", "جنط إيد وچتف", "Handbags and shoulder bags"],
        ["backpacks", "جنط ظهر وقماش", "Backpacks and totes"],
        ["wallets", "محافظ", "Wallets"],
        ["belts", "أحزمة", "Belts"],
        ["sunglasses-scarves", "مناظر وسكارفات", "Sunglasses and scarves"],
    ],
    shopWords({
        shelf: SHELF,
        shelfSub: SHELF_SUB,
        more: MORE,
        tagline: { ar: "جنط واكسسوارات", en: "Bags and accessories", ku: "جانتا و ئێکسسوارات" },
        about: {
            ar: "متجر جنط عراقي: جنط إيد وچتف وظهر، ومحافظ وأحزمة ومناظر وسكارفات. گوللنا وين تروح بيها وشنو تشيل ونقترحلك. نأكد كل طلب وياك، والدفع عند الاستلام.",
            en: "An Iraqi bag shop: handbags, shoulder bags, backpacks, wallets, belts, sunglasses and scarves. Tell us where you will take it and what you carry, and we will suggest one. We confirm every order with you, and you pay on delivery.",
        },
    }),
);
const pack: ContentPack = adapt(generalPack);

export const jantaTemplate: StoreTemplate = {
    id: JANTA_ID,
    version: 1,
    name_i18n: { en: "Janta", ar: "جنطة" },
    description_i18n: {
        en: "For bags and accessories: a leather bag whose zip opens under the shopper's finger, with one of your products inside. The small things hang from a strap and swing.",
        ar: "للجنط والاكسسوارات: جنطة جلد ينفتح سحّابها بإيد الزبون ويلگى جواها واحد من منتجاتك. والأغراض الصغيرة معلّگة بحزام وتتأرجح.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#3a2205",
            secondary: "#2a1a02",
            accent: "#3a2205",
            surface: "#fdf3cf",
            surface_alt: "#f9e29b",
            ink: "#2a1a02",
            success: "#5a3d00",
            danger: "#a8201a",
        },
        typography: { display: "Almarai", body: "DM Sans", display_ar: "Almarai", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: JANTA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: JANTA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("zip_open"),
            lookGrid(s, JANTA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("charm_rail"),
            s("photo_ask", {
                dark: false,
                image_url: scene(JANTA_ID, "ask"),
                image_wide_url: scene(JANTA_ID, "ask-wide"),
                heading_i18n: { ar: "وين رايح بيها؟", en: "Where are you taking it?", ku: "بۆ کوێی دەبەیت؟" },
                body_i18n: { ar: "گوللنا شنو تشيل ونقترحلك.", en: "Tell us what you carry and we will suggest one.", ku: "پێمان بڵێ چی هەڵدەگریت و یەکێکت بۆ پێشنیار دەکەین." },
                button_label_i18n: { ar: "راسلنا واتساب", en: "Ask us on WhatsApp", ku: "لە واتساپ بۆمان بنووسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد جنطة. تگدرون تقترحولي؟", en: "Hi, I need a bag. Can you suggest one?", ku: "سڵاو، جانتایەکم دەوێت. دەتوانن یەکێکم بۆ پێشنیار بکەن؟" },
            }),
        ],
        category: lookCategory(s, JANTA_ID),
        product: sceneProduct(s, pack, { lookId: JANTA_ID, scene: "zip", more_i18n: MORE }),
        ...lookCommerce(s, JANTA_ID, pack),
        search: lookSearch(s, JANTA_ID),
        ...storyPages(s, pack),
    },
};
