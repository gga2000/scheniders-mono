// =====================================================================
// Neutral section headings + contact copy for packs that bring none
// =====================================================================
// The signature direction titles its sections ("Why shop with us?",
// "Shop by category", …) and puts a contact card beside its FAQs. A pack
// may word these for its niche; one that doesn't gets these — copy that
// names no store, no niche and no promise (no reply speed, and no "any
// time" either), so it is true for any merchant.
//
// Before this existed the fallback was the perfume pack's headings, which
// were Scheniders' own ("ليش شنايدر؟" / "Why Scheniders?"), so every
// merchant who picked the Signature look shipped another store's name.
// =====================================================================

import type { ContentPack, PackContact, PackHeadings } from "./types";

export const NEUTRAL_HEADINGS: PackHeadings = {
    spotlights: {
        eyebrow_i18n: { ar: "الأقسام", en: "Categories", ku: "بەشەکان" },
        title_i18n: { ar: "تسوّق حسب القسم", en: "Shop by category", ku: "بەپێی بەش بکڕە" },
    },
    collections: {
        eyebrow_i18n: { ar: "مختاراتنا", en: "Our picks", ku: "هەڵبژاردەکانمان" },
        title_i18n: { ar: "اخترناها إلك", en: "Picked for you", ku: "بۆ تۆمان هەڵبژاردوون" },
    },
    testimonials: {
        eyebrow_i18n: { ar: "آراء زبائننا", en: "What our customers say", ku: "بۆچوونی کڕیارەکانمان" },
        title_i18n: { ar: "بكلام زبائننا", en: "In our customers' words", ku: "بە قسەی کڕیارەکانمان" },
    },
    pillars: {
        eyebrow_i18n: { ar: "ضماناتنا", en: "Our guarantees", ku: "گەرەنتییەکانمان" },
        title_i18n: { ar: "ليش تشتري منّا؟", en: "Why shop with us?", ku: "بۆچی لە ئێمە بکڕیت؟" },
    },
    pillars_about: {
        eyebrow_i18n: { ar: "مميزاتنا", en: "Highlights", ku: "تایبەتمەندییەکانمان" },
        title_i18n: { ar: "شنو يميّزنا؟", en: "What sets us apart", ku: "چی جیامان دەکاتەوە؟" },
    },
    faq: {
        eyebrow_i18n: { ar: "أسئلة وأجوبة", en: "Questions & answers", ku: "پرسیار و وەڵام" },
        title_i18n: { ar: "الأسئلة الأكثر شيوعاً", en: "Frequently asked questions", ku: "پرسیارە باوەکان" },
        sub_i18n: { ar: "أجوبة أكثر الأسئلة اللي توصلنا", en: "Answers to the questions we hear most", ku: "وەڵامی ئەو پرسیارانەی زۆر پێمان دەگەن" },
        sub_more_i18n: {
            ar: "هنا أجوبة أكثر الأسئلة اللي توصلنا، وإذا تحتاج شي ثاني راسلنا.",
            en: "Answers to the questions we hear most — message us for anything else.",
            ku: "لێرە وەڵامی ئەو پرسیارانەیە کە زۆر پێمان دەگەن، بۆ هەر شتێکی تر نامەمان بۆ بنێرە.",
        },
    },
    contact_page: {
        eyebrow_i18n: { ar: "تواصل ويانا", en: "Contact us", ku: "پەیوەندیمان پێوە بکە" },
        title_i18n: { ar: "عندك سؤال؟ خلّي نساعدك", en: "Questions? Let us help", ku: "پرسیارت هەیە؟ با یارمەتیت بدەین" },
        sub_i18n: {
            ar: "راسلنا بأي سؤال، وتكدر تشوف الأسئلة الشائعة هم.",
            en: "Send us any question — the FAQ may help too.",
            ku: "هەر پرسیارێکت هەیە بۆمان بنێرە، و دەتوانیت پرسیارە باوەکانیش ببینیت.",
        },
    },
    catalog_i18n: { ar: "منتجاتنا", en: "Our products", ku: "بەرهەمەکانمان" },
    see_all_i18n: { ar: "شوفهم كلهم", en: "See them all", ku: "هەموویان ببینە" },
    see_more_i18n: { ar: "عرض المزيد", en: "Show more", ku: "زیاتر پیشان بدە" },
    reviews_gallery_i18n: { ar: "من رسائل زبائننا", en: "From our customers' messages", ku: "لە نامەی کڕیارەکانمانەوە" },
};

export const NEUTRAL_CONTACT: PackContact = {
    home: {
        title_i18n: { ar: "عندك سؤال؟", en: "Have a question?", ku: "پرسیارت هەیە؟" },
        sub_i18n: { ar: "اكتبلنا سؤالك على واتساب", en: "Send us your question on WhatsApp", ku: "پرسیارەکەت لە واتسئاپ بۆمان بنووسە" },
        cta_label_i18n: { ar: "راسلنا على واتساب", en: "Chat on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
    },
    more: {
        title_i18n: { ar: "عندك أسئلة ثانية؟", en: "More questions?", ku: "پرسیاری ترت هەیە؟" },
        sub_i18n: { ar: "إذا تحتاج معلومات أكثر، راسلنا.", en: "If you need anything else, message us.", ku: "ئەگەر زانیاری زیاترت دەوێت، نامەمان بۆ بنێرە." },
        cta_label_i18n: { ar: "تواصل ويانا", en: "Contact us", ku: "پەیوەندیمان پێوە بکە" },
    },
};

/** The headings a pack's store shows: its own, or the neutral set. */
export function resolvePackHeadings(pack: ContentPack): PackHeadings {
    return pack.headings ?? NEUTRAL_HEADINGS;
}

/** The contact-card copy a pack's store shows: its own, or the neutral set. */
export function resolvePackContact(pack: ContentPack): PackContact {
    return pack.contact ?? NEUTRAL_CONTACT;
}
