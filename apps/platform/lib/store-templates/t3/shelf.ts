// =====================================================================
// Store template — Shelf («الرف»), pharmacy and health
// =====================================================================
// A pharmacy counter: a search field that never leaves, one question, and
// a blister pack whose pills open the shop's needs. Then the products
// stand on coloured shelves with their prices on the shelf edge, and the
// whole stock follows as a list a thumb can run down.
//
// Honesty: no medical claim, no "doctor recommended", no licence shown
// unless the merchant writes one; a pill no product answers is not there.
// =====================================================================

import type { StoreTemplate } from "../types";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { generalPack } from "../content-packs/general";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookGrid, lookProduct, lookSearch, scene, withShelfTitle } from "./shared";

export const SHELF_ID = "t3_shelf";

const s = makeSectionFactory(SHELF_ID);
const LIST = { ar: "كل المنتجات", en: "All products", ku: "هەموو بەرهەمەکان" };
const LIST_SUB = { ar: "ضيف اللي تحتاجه وكمّل.", en: "Add what you need and go." };

const adapt = withShelfTitle(LIST, LIST_SUB, {
    tagline_i18n: { ar: "صحة وعناية توصل لبابك", en: "Health and care, delivered to your door" },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are" },
        body_i18n: {
            ar: "متجر عراقي للصحة والعناية اليومية. نأكد كل طلب وياك قبل ما يطلع، والدفع عند الاستلام لكل المحافظات. وإذا تدوّر على شي مو موجود، اسألنا.",
            en: "An Iraqi shop for health and daily care. We confirm every order with you before it leaves, cash on delivery to every governorate. Looking for something we do not list? Ask us.",
        },
    },
});
const pack: ContentPack = adapt(generalPack);
const pill = (ar: string, en: string, wordAr: string, wordEn: string) => ({
    label_i18n: { ar, en },
    search_word_i18n: { ar: wordAr, en: wordEn },
});

export const shelfTemplate: StoreTemplate = {
    id: SHELF_ID,
    version: 1,
    name_i18n: { en: "Shelf", ar: "الرف" },
    description_i18n: {
        en: "For pharmacies and health shops: a search field always in sight, a blister pack that opens each need, products on real shelves with the price on the edge, and a fast list to add from.",
        ar: "للصيدليات ومتاجر الصحة: بحث دايماً كدامك، شريط حبوب يفتح كل حاجة، منتجات على رفوف حقيقية والسعر على الحافة، وقائمة سريعة تضيف منها.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#0b5a45",
            secondary: "#08392c",
            accent: "#fbe27a",
            surface: "#f6faf8",
            surface_alt: "#ffffff",
            ink: "#0e2a22",
            success: "#0b6b4c",
            danger: "#c23420",
        },
        typography: { display: "Manrope", body: "Manrope", display_ar: "IBM Plex Sans Arabic", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: SHELF_ID, show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { look_id: SHELF_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("blister_pack", {
                items: [
                    pill("فيتامينات", "Vitamins", "فيتامينات", "vitamins"),
                    pill("العناية بالجسم", "Body care", "لوشن", "lotion"),
                    pill("أجهزة قياس", "Monitors", "جهاز", "screen"),
                    pill("إسعافات", "First aid", "لزكات", "plasters"),
                    pill("الأسنان", "Teeth", "أسنان", "toothpaste"),
                    pill("الحرارة", "Temperature", "محرار", "thermometer"),
                    pill("للأطفال", "Children", "للأطفال", "children"),
                    pill("الأم والطفل", "Mother and baby", "رضيع", "baby"),
                    pill("الشعر", "Hair", "شعر", "hair"),
                ],
            }),
            s("shelf_rows", { max_shelves: 2 }),
            s("photo_ask", {
                photo_layout: "photo_and_panel",
                image_url: scene(SHELF_ID, "glass"),
                heading_i18n: { ar: "ما لكيت اللي تدوّر عليه؟", en: "Could not find it?" },
                body_i18n: { ar: "دزلنا اسمه أو صورته ونكلك إذا موجود.", en: "Send us its name or a photo and we will tell you if we have it." },
                button_label_i18n: { ar: "دز اسمه واتساب", en: "Send it on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أدوّر على هالمنتج: ", en: "Hi, I am looking for: " },
            }),
            lookGrid(s, SHELF_ID, { heading_i18n: LIST, subheading_i18n: LIST_SUB }),
        ],
        category: lookCategory(s, SHELF_ID),
        product: lookProduct(s, pack, {
            lookId: SHELF_ID,
            scene: "shelf_edge",
            highlights: "labels",
            add_i18n: { ar: "ضيف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
            whatsapp_i18n: { ar: "اسأل عنه واتساب", en: "Ask about it on WhatsApp", ku: "لە واتسئاپ بپرسە" },
            more_i18n: LIST,
        }),
        ...commercePages(s, { lookId: SHELF_ID, trust: pack.trust.slice(0, 2) }),
        search: lookSearch(s, SHELF_ID),
        ...storyPages(s, pack),
    },
};
