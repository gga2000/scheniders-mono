// =====================================================================
// Store template — Dawn («فجر»), beauty and skincare
// =====================================================================
// One shelf, two times of day. The home page opens on the products in
// morning light; a tap on «المسا» turns the same photo to night and the
// whole store with it, and the routine under it changes too: real
// products, in the order they are used, one button to add them all. Then
// the textures close up, then the whole shelf.
//
// Honesty: the routine is the merchant's own products at their own prices
// and its total is their sum, no bundle saving is claimed; no reviews, no
// result promised to anyone's skin.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { beautyPack } from "../content-packs/beauty";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookProduct, lookSearch, scene, withShelfTitle } from "./shared";

export const DAWN_ID = "t3_dawn";

const s = makeSectionFactory(DAWN_ID);
const SHELF = { ar: "الرف كله", en: "The whole shelf", ku: "هەموو ڕەفەکە" };
const SHELF_SUB = { ar: "كل قطعة إلها خطوة بروتينج.", en: "Every piece has its step in your routine." };
const texture = (label: [string, string], body: [string, string], image: string) => ({
    label_i18n: { ar: label[0], en: label[1] },
    body_i18n: { ar: body[0], en: body[1] },
    image_url: scene(DAWN_ID, image),
    dark: false,
    href: "/products",
});

const adapt = withShelfTitle(SHELF, SHELF_SUB, {
    tagline_i18n: { ar: "روتين للصبح وروتين للمسا", en: "A routine for the morning, one for the night" },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are" },
        body_i18n: {
            ar: "متجر عراقي للعناية بالبشرة. نرتب المنتجات مثل ما تستعمليها: خطوات للصبح وخطوات للمسا. نأكد كل طلب وياج قبل ما يطلع، والدفع عند الاستلام.",
            en: "An Iraqi skincare shop. We lay the products out the way you use them: steps for the morning, steps for the night. We confirm every order with you before it leaves, and you pay on delivery.",
        },
    },
    // What the shop itself does; nothing about where its stock comes from.
    trust: [
        { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
        { ar: "نأكد الطلب وياج", en: "We confirm your order" },
        { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate" },
        { ar: "نجاوب عالواتساب", en: "We answer on WhatsApp" },
    ],
});
const pack: ContentPack = adapt(beautyPack);

export const dawnTemplate: StoreTemplate = {
    id: DAWN_ID,
    version: 1,
    name_i18n: { en: "Dawn", ar: "فجر" },
    description_i18n: {
        en: "For skincare and beauty: one photo that turns from morning to night with a tap, a morning and an evening routine added to the cart together, and textures close up.",
        ar: "للعناية والتجميل: صورة تتحول من الصبح لليل بضغطة وحدة، روتين للصبح وروتين لليل ينضاف كله للسلة، والملمس عن قرب.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#a8461f",
            secondary: "#2b1a14",
            accent: "#f3b48c",
            surface: "#fffaf6",
            surface_alt: "#f8ebe1",
            ink: "#2b1a14",
            success: "#2f6b4f",
            danger: "#b3261e",
        },
        typography: { display: "Outfit", body: "DM Sans", display_ar: "Alexandria", body_ar: "Readex Pro", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: DAWN_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: DAWN_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("routine_switch"),
            s("texture_words", {
                items: [
                    texture(["جل", "Gel"], ["بارد وخفيف، يختفي قبل ما تخلصين تدليكه.", "Cool and light, gone before you finish."], "gel"),
                    texture(["كريم", "Cream"], ["غني ويلف البشرة، لليالي الشتا.", "Rich and wrapping, for winter nights."], "texture"),
                    texture(["زيت", "Oil"], ["قطرة وحدة تنفرش على الوجه كله.", "One drop covers the whole face."], "oil"),
                ],
            }),
            lookGrid(s, DAWN_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("photo_ask", {
                dark: false,
                image_url: scene(DAWN_ID, "hands"),
                image_wide_url: scene(DAWN_ID, "hands-wide"),
                heading_i18n: { ar: "محتارة شنو يناسبج؟", en: "Not sure what suits you?" },
                body_i18n: { ar: "احچيلنا عن بشرتج ونساعدج تختارين.", en: "Tell us about your skin and we will help you choose." },
                button_label_i18n: { ar: "اسألينا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أحتاج مساعدة أختار منتج لبشرتي", en: "Hi, I need help choosing something for my skin" },
            }),
        ],
        category: lookCategory(s, DAWN_ID),
        product: lookProduct(s, pack, {
            lookId: DAWN_ID,
            scene: "sky",
            highlights: "lines",
            add_i18n: { ar: "أضيفي للسلة", en: "Add to bag", ku: "بخە ناو سەبەتە" },
            whatsapp_i18n: { ar: "اطلبي عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
            more_i18n: { ar: "من نفس الرف", en: "From the same shelf", ku: "لە هەمان ڕەف" },
        }),
        ...lookCommerce(s, DAWN_ID, pack),
        search: lookSearch(s, DAWN_ID),
        ...storyPages(s, pack),
    },
};
