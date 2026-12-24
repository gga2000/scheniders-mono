// =====================================================================
// Store template — Quilt («لحاف»), mother and baby
// =====================================================================
// A patchwork quilt: words, photos, products and printed cloth sewn edge
// to edge. Then a tailor's tape the mother pulls to her baby's stage, and
// every product as two patches on a checkerboard.
//
// Honesty: no "safe", "organic" or "doctor approved" (only the merchant
// knows); a stage no product mentions is not on the tape.
// =====================================================================

import type { StoreTemplate } from "../types";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { kidsPack } from "../content-packs/kids";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookGrid, lookProduct, lookSearch, scene, withShelfTitle } from "./shared";

export const QUILT_ID = "t3_quilt";

const s = makeSectionFactory(QUILT_ID);
const ALL = { ar: "كل القطع", en: "Every piece", ku: "هەموو پارچەکان" };
const ALL_SUB = { ar: "اضغطي على أي قطعة وشوفيها.", en: "Tap any patch to open it." };

const adapt = withShelfTitle(ALL, ALL_SUB, {
    tagline_i18n: { ar: "للأم ولأول سنة من عمر طفلها", en: "For mothers and the first year" },
    story: {
        title_i18n: { ar: "حكايتنا", en: "Our story" },
        body_i18n: {
            ar: "متجر عراقي للأم والطفل. نختار أشياء ناعمة وعملية لأول سنة، نأكد كل طلب وياج قبل ما يطلع، والدفع عند الاستلام لكل المحافظات.",
            en: "An Iraqi shop for mothers and babies. We choose soft, useful things for the first year, confirm every order with you before it leaves, and you pay cash on delivery in every governorate.",
        },
    },
});
const pack: ContentPack = adapt(kidsPack);
const stage = (ar: string, en: string, wordAr: string, wordEn: string) => ({
    label_i18n: { ar, en },
    search_word_i18n: { ar: wordAr, en: wordEn },
});

export const quiltTemplate: StoreTemplate = {
    id: QUILT_ID,
    version: 1,
    name_i18n: { en: "Quilt", ar: "لحاف" },
    description_i18n: {
        en: "For mother and baby: the whole shop is a patchwork quilt, with a tape measure to pull to the baby's stage and a stitched checkerboard of products.",
        ar: "للأم والطفل: المتجر كله لحاف متخيّط قطعة قطعة، وشريط قياس تسحبه على عمر الطفل، ومنتجات مرتبة مثل رقعة مخيّطة.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#9c3a26",
            secondary: "#1f2b4d",
            accent: "#f1d58a",
            surface: "#dce8f1",
            surface_alt: "#fffaf0",
            ink: "#1f2b4d",
            success: "#2f6b45",
            danger: "#b3261e",
        },
        typography: { display: "Playfair Display", body: "DM Sans", display_ar: "Noto Naskh Arabic", body_ar: "Alexandria", scale: "comfortable" },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: QUILT_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: QUILT_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("patch_quilt", { image_url: scene(QUILT_ID, "quilt") }),
            s("stage_tape", {
                items: [
                    stage("الولادة", "Newborn", "من الولادة", "from birth"),
                    stage("6 شهور", "6 months", "من 6 شهور", "from 6 months"),
                    stage("سنة", "1 year", "من سنة", "from 1 year"),
                    stage("للأم", "For you", "الأم", "mother"),
                ],
            }),
            s("photo_ask", {
                photo_layout: "stitched_patch",
                image_url: scene(QUILT_ID, "hands"),
                heading_i18n: { ar: "أول طفل؟ اسألينا.", en: "First baby? Ask us." },
                body_i18n: { ar: "كليلنا شكد عمره ونكلج شنو يحتاج فعلاً.", en: "Tell us how old they are and we will say what they really need." },
                button_label_i18n: { ar: "اسألينا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد أعرف شنو يحتاج طفلي بعمر ", en: "Hi, I would like to know what my baby needs at " },
            }),
            lookGrid(s, QUILT_ID, { heading_i18n: ALL, subheading_i18n: ALL_SUB }),
        ],
        category: lookCategory(s, QUILT_ID),
        product: lookProduct(s, pack, {
            lookId: QUILT_ID,
            scene: "patchwork",
            highlights: "patches",
            add_i18n: { ar: "ضيفيه للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
            whatsapp_i18n: { ar: "اطلبيه عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
            more_i18n: ALL,
        }),
        ...commercePages(s, { lookId: QUILT_ID, trust: pack.trust.slice(0, 2) }),
        search: lookSearch(s, QUILT_ID),
        ...storyPages(s, pack, { link: { label_i18n: { ar: "شوف القطع", en: "See every piece", ku: "پارچەکان ببینە" }, href: "/products" } }),
    },
};
