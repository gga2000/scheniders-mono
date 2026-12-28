// =====================================================================
// Section field meta — localized labels + help for AutoForm fields
// =====================================================================
// AutoForm historically derived field labels by humanizing the schema
// key ("cta_href" → "CTA Href") — English-only developer vocabulary in
// an Arabic-first editor. This module is the label/help channel:
//
//   resolveFieldLabel(sectionType, key, locale)
//     1. per-section override (SECTION_FIELD_META)
//     2. generic dictionary (GENERIC_FIELD_LABELS — ~50 recurring keys)
//     3. the old humanized English key (fallback — never breaks)
//
// Keys are normalized before lookup: lowercased, `_i18n` suffix
// stripped, so `title_i18n` and `title` share one entry.
//
// Help strings are deliberately sparse: only fields whose PURPOSE is
// unclear get help — restating the label as a sentence is noise.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";
import { promiseNote, type PromiseField, type PromiseNote } from "@scheniders/sections/helpers/promise-fields";
import { STRINGS, t, type EditorString } from "@/lib/editor-i18n";
import { LOOK_SECTION_FIELDS } from "@/lib/look-field-labels";
import type { SectionFieldWords } from "@/lib/look-field-labels/types";
import { CATALOGUE_ENUM_LABELS, CATALOGUE_FIELD_LABELS } from "@/lib/section-field-labels";

function normalizeKey(key: string): string {
    return key.toLowerCase().replace(/_i18n$/, "");
}

/* ── Generic labels (shared across all sections) ─────────────────── */

const GENERIC_FIELD_LABELS: Record<string, EditorString> = {
    ...CATALOGUE_FIELD_LABELS,
    title: { en: "Title", ar: "العنوان", ku: "ناونیشان" },
    subtitle: { en: "Subheading", ar: "العنوان الفرعي", ku: "ژێرسەردێڕ" },
    heading: { en: "Heading", ar: "العنوان", ku: "سەردێڕ" },
    subheading: { en: "Subheading", ar: "العنوان الفرعي", ku: "ژێرسەردێڕ" },
    eyebrow: { en: "Small line above the title", ar: "سطر صغير فوق العنوان", ku: "دێڕی بچووک لەسەر ناونیشان" },
    kicker: { en: "Small line above the title", ar: "سطر صغير فوق العنوان", ku: "دێڕی بچووک لەسەر ناونیشان" },
    body: { en: "Text", ar: "النص", ku: "دەق" },
    description: { en: "Description", ar: "الوصف", ku: "وەسف" },
    paragraphs: { en: "Paragraphs", ar: "الفقرات", ku: "بڕگەکان" },
    quote: { en: "Quote", ar: "الاقتباس", ku: "وتە" },
    badge: { en: "Badge", ar: "الشارة", ku: "باج" },
    label: { en: "Label", ar: "التسمية", ku: "ناولێنان" },
    name: { en: "Name", ar: "الاسم", ku: "ناو" },
    city: { en: "City", ar: "المدينة", ku: "شار" },
    rating: { en: "Rating", ar: "التقييم", ku: "هەڵسەنگاندن" },
    question: { en: "Question", ar: "السؤال", ku: "پرسیار" },
    answer: { en: "Answer", ar: "الجواب", ku: "وەڵام" },
    icon: { en: "Icon", ar: "الأيقونة", ku: "ئایکۆن" },
    items: { en: "Items", ar: "العناصر", ku: "بڕگەکان" },
    logos: { en: "Logos", ar: "الشعارات", ku: "لۆگۆکان" },
    images: { en: "Images", ar: "الصور", ku: "وێنەکان" },
    pills: { en: "Pills", ar: "الشارات", ku: "پیلەکان" },
    stats: { en: "Numbers", ar: "الأرقام", ku: "ژمارەکان" },
    features: { en: "Features", ar: "المزايا", ku: "تایبەتمەندییەکان" },
    testimonials: { en: "Customer reviews", ar: "آراء الزباين", ku: "ڕای کڕیاران" },
    faqs: { en: "Questions & answers", ar: "الأسئلة والأجوبة", ku: "پرسیار و وەڵامەکان" },
    slides: { en: "Slides", ar: "الشرائح", ku: "سلایدەکان" },

    image_url: { en: "Image", ar: "الصورة", ku: "وێنە" },
    image_alt: { en: "Image description (for search engines)", ar: "وصف الصورة (لمحركات البحث)", ku: "وەسفی وێنە (بۆ بزوێنەرەکانی گەڕان)" },
    alt: { en: "Image description", ar: "وصف الصورة", ku: "وەسفی وێنە" },
    video_url: { en: "Video", ar: "الفيديو", ku: "ڤیدیۆ" },
    poster_url: { en: "Video cover image", ar: "صورة غلاف الفيديو", ku: "وێنەی بەرگی ڤیدیۆ" },
    autoplay: { en: "Autoplay", ar: "تشغيل تلقائي", ku: "لێدانی خۆکار" },

    cta_label: { en: "Button text", ar: "نص الزر", ku: "دەقی دوگمە" },
    cta_href: { en: "Button link", ar: "رابط الزر", ku: "بەستەری دوگمە" },
    button_label: { en: "Button text", ar: "نص الزر", ku: "دەقی دوگمە" },
    link_label: { en: "Link text", ar: "نص الرابط", ku: "دەقی بەستەر" },
    link_href: { en: "Link", ar: "الرابط", ku: "بەستەر" },
    href: { en: "Link", ar: "الرابط", ku: "بەستەر" },
    secondary_cta_kind: { en: "Second button type", ar: "نوع الزر الثاني", ku: "جۆری دوگمەی دووەم" },
    secondary_cta_label: { en: "Second button text", ar: "نص الزر الثاني", ku: "دەقی دوگمەی دووەم" },
    secondary_cta_value: { en: "Second button destination", ar: "وجهة الزر الثاني", ku: "ئامانجی دوگمەی دووەم" },
    whatsapp_label: { en: "WhatsApp button text", ar: "نص زر واتساب", ku: "دەقی دوگمەی واتساپ" },
    wa_number: { en: "WhatsApp number", ar: "رقم واتساب", ku: "ژمارەی واتساپ" },
    whatsapp_number: { en: "WhatsApp number", ar: "رقم واتساب", ku: "ژمارەی واتساپ" },
    phone: { en: "Phone number", ar: "رقم الموبايل", ku: "ژمارەی تەلەفۆن" },
    email: { en: "Email", ar: "البريد الإلكتروني", ku: "ئیمەیڵ" },

    placeholder: { en: "Placeholder text", ar: "النص التوضيحي داخل الحقل", ku: "دەقی ڕوونکەرەوە" },
    success_message: { en: "Success message", ar: "رسالة النجاح", ku: "پەیامی سەرکەوتن" },

    columns: { en: "Columns", ar: "الأعمدة", ku: "ستوونەکان" },
    cols_mobile: { en: "Columns on phones", ar: "الأعمدة على الموبايل", ku: "ستوونەکان لە مۆبایل" },
    cols_desktop: { en: "Columns on desktop", ar: "الأعمدة على الكمبيوتر", ku: "ستوونەکان لە کۆمپیوتەر" },
    layout: { en: "Layout", ar: "التخطيط", ku: "ڕووکار" },
    align: { en: "Alignment", ar: "المحاذاة", ku: "ڕیزکردن" },
    density: { en: "Density", ar: "الكثافة", ku: "چڕی" },
    bg: { en: "Background", ar: "الخلفية", ku: "پاشبنەما" },
    tint: { en: "Tint", ar: "درجة اللون", ku: "ڕەنگاڵە" },
    overlay_opacity: { en: "Overlay darkness", ar: "تعتيم الخلفية", ku: "تاریکی پاشبنەما" },

    limit: { en: "How many to show", ar: "عدد العناصر المعروضة", ku: "چەند دانە پیشان بدرێت" },
    source: { en: "Products source", ar: "مصدر المنتجات", ku: "سەرچاوەی بەرهەمەکان" },
    sort: { en: "Sort by", ar: "الترتيب حسب", ku: "ڕیزکردن بەپێی" },
    mode: { en: "Mode", ar: "الطريقة", ku: "شێواز" },
    query: { en: "Search query", ar: "كلمة البحث", ku: "پرسی گەڕان" },
    handle: { en: "Handle", ar: "المعرّف", ku: "ناسێنەر" },
    category_id: { en: "Category", ar: "التصنيف", ku: "پۆل" },
    category_slug: { en: "Category", ar: "التصنيف", ku: "پۆل" },
    product_ids: { en: "Chosen products", ar: "المنتجات المختارة", ku: "بەرهەمە هەڵبژێردراوەکان" },
    manual_skus: { en: "Product codes (SKU)", ar: "أكواد المنتجات (SKU)", ku: "کۆدی بەرهەمەکان (SKU)" },
    analytics_tag: { en: "Analytics tag", ar: "وسم التحليلات", ku: "تاگی شیکاری" },
    show_prices: { en: "Show prices", ar: "إظهار الأسعار", ku: "نرخەکان پیشان بدە" },
    countdown_to_iso: { en: "Ends at", ar: "ينتهي في", ku: "کۆتایی دێت لە" },
    target_iso: { en: "Ends at", ar: "ينتهي في", ku: "کۆتایی دێت لە" },
    discount_code: { en: "Discount code", ar: "كود الخصم", ku: "کۆدی داشکاندن" },
    threshold_iqd: { en: "Minimum order (IQD)", ar: "الحد الأدنى للطلب (د.ع)", ku: "کەمترین داواکاری (د.ع)" },
    html: { en: "HTML code", ar: "كود HTML", ku: "کۆدی HTML" },
    scribble_color: { en: "Accent color", ar: "لون التمييز", ku: "ڕەنگی جیاکەرەوە" },
    see_all_label: { en: "“See all” button text", ar: "نص زر «عرض الكل»", ku: "دەقی دوگمەی «هەموو ببینە»" },
};

/* ── Sparse help — only where the label alone isn't enough ────────── */

const GENERIC_FIELD_HELP: Record<string, EditorString> = {
    // Keys are normalized (lower-case, `_i18n` dropped) before lookup.
    badge: { en: "Write {pct} where the discount should appear, e.g. “Up to {pct} off”. It shows your biggest real discount when “Offer badge” below is set to “Biggest discount”.", ar: "اكتب {pct} وين تريد يطلع الخصم، مثل «خصم لحد {pct}». يطلع بيه أكبر خصم حقيقي لما تختار «أكبر خصم» بـ«شارة العرض» جوّه.", ku: "{pct} بنووسە لەو شوێنەی داشکاندنەکە دەردەکەوێت، وەک «تا {pct} داشکاندن». گەورەترین داشکاندنی ڕاستەقینە پیشان دەدات کاتێک «گەورەترین داشکاندن» لە «نیشانەی ئۆفەر» لە خوارەوە هەڵدەبژێریت." },
    eyebrow: { en: "Optional — e.g. your store name or “New”.", ar: "اختياري — مثلاً اسم متجرك أو «جديد».", ku: "ئارەزوومەندانە — بۆ نموونە ناوی فرۆشگاکەت یان «نوێ»." },
    cta_href: { en: "The page the button opens.", ar: "الصفحة اللي يفتحها الزر.", ku: "ئەو پەڕەیەی دوگمەکە دەیکاتەوە." },
    image_alt: { en: "Describe the image in a few words — helps Google find you.", ar: "اوصف الصورة بكلمات قليلة، حتى كوكل يلكاك.", ku: "بە چەند وشەیەک وێنەکە وەسف بکە — یارمەتی گووگڵ دەدات بتدۆزێتەوە." },
    manual_skus: { en: "Comma-separated product codes from your Products page.", ar: "أكواد المنتجات من صفحة المنتجات، بيناتها فواصل.", ku: "کۆدی بەرهەمەکان بە کۆما جیاکراوە لە پەڕەی بەرهەمەکان." },
    analytics_tag: { en: "Optional — a name for tracking clicks on this section.", ar: "اختياري — اسم لتتبّع النقرات على هذا القسم.", ku: "ئارەزوومەندانە — ناوێک بۆ شوێنکەوتنی کلیکەکان لەم بەشە." },
    show_price_breaks: { en: "For products with “Volume pricing” in their editor: the prices show as cards to pick from.", ar: "للمنتجات اللي بيها «سعر حسب الكمية» بصفحة تعديلها: أسعارها تطلع كبطاقات يختار منها الزبون.", ku: "بۆ ئەو بەرهەمانەی «نرخ بەپێی بڕ»یان هەیە: نرخەکانیان وەک کارتی هەڵبژاردن دەردەکەون." },
    bar_shows_product: { en: "Off: the bar is the button alone, with the price written in it.", ar: "إذا طفّيته يبقى الزر وحده، والسعر مكتوب بيه.", ku: "ئەگەر بیکوژێنیتەوە، تەنها دوگمەکە دەمێنێتەوە و نرخەکەی تێدا نووسراوە." },
    colour_photos: { en: "For products where each colour has a photo of its own in the product's choices. Without photos the dots stay.", ar: "للمنتجات اللي ضايف لكل لون صورته بخيارات المنتج. إذا ماكو صور تبقى النقاط.", ku: "بۆ ئەو بەرهەمانەی بۆ هەر ڕەنگێک وێنەی خۆیت لە هەڵبژاردەکانی بەرهەمەکەدا داناوە. بەبێ وێنە، خاڵەکان دەمێننەوە." },
    limit: { en: "Maximum number of products shown in this section.", ar: "أقصى عدد منتجات يطلع بهذا القسم.", ku: "زۆرترین ژمارەی بەرهەم کە لەم بەشەدا دەردەکەوێت." },
    overlay_opacity: { en: "Higher = darker image, easier-to-read text.", ar: "أعلى = صورة أغمق ونص أوضح.", ku: "بەرزتر = وێنەی تاریکتر و دەقی ڕوونتر." },
    countdown_to_iso: { en: "Date and time the countdown reaches zero.", ar: "التاريخ والوقت اللي يوصل بيه العدّاد للصفر.", ku: "بەروار و کاتی گەیشتنی ژمێرەر بە سفر." },
    target_iso: { en: "Date and time the countdown reaches zero.", ar: "التاريخ والوقت اللي يوصل بيه العدّاد للصفر.", ku: "بەروار و کاتی گەیشتنی ژمێرەر بە سفر." },
    discount_code: { en: "The code your customer types at checkout.", ar: "الكود اللي يكتبه زبونك وقت الدفع.", ku: "ئەو کۆدەی کڕیارەکەت لە کاتی پارەداندا دەینووسێت." },
    threshold_iqd: { en: "Offer applies from this order total.", ar: "العرض يشتغل من هذا المجموع وفوق.", ku: "ئۆفەرەکە لەم کۆیەوە دەستپێدەکات." },
    secondary_cta_value: { en: "Phone number, or category link — depends on the type above.", ar: "رقم موبايل أو رابط تصنيف — حسب النوع اللي فوق.", ku: "ژمارەی تەلەفۆن یان بەستەری پۆل — بەپێی جۆرەکەی سەرەوە." },
};

/* ── Promise notes — fields the store reads by the shop's settings ── */

/**
 * What the editor says under a field whose text the store decides from
 * the shop's settings (a section's `promiseFields`), by what it holds:
 * a door-check line shows only while «وعد عند الباب» is on (Delivery
 * fees), the delivery-time label and an answer left empty say the store's
 * delivery time or return window. A note about the delivery time names
 * where the merchant sets it: «وقت التوصيل» on Delivery fees. Short, in
 * the merchant's words.
 */
const PROMISE_NOTES = {
    door_check_slot: {
        en: "The ready-made line shows only while “Promise at the door” is on in Delivery fees. Words you write yourself show as written.",
        ar: "الجملة الجاهزة تطلع بس لما يكون «وعد عند الباب» مشغّل بأجور التوصيل. الكلام اللي تكتبه انت يطلع مثل ما كتبته.",
        ku: "دێڕە ئامادەکراوەکە تەنها کاتێک دەردەکەوێت کە «بەڵێن لەبەردەم دەرگا» لە کرێی گەیاندن هەڵکرابێت. ئەو وشانەی خۆت دەینووسیت وەک خۆیان دەردەکەون.",
    },
    door_check: {
        en: "Shows only while “Promise at the door” is on in Delivery fees.",
        ar: "تطلع بس لما يكون «وعد عند الباب» مشغّل بأجور التوصيل.",
        ku: "تەنها کاتێک دەردەکەوێت کە «بەڵێن لەبەردەم دەرگا» لە کرێی گەیاندن هەڵکرابێت.",
    },
    delivery_time: {
        en: "Your store's delivery time shows in its place, the one set under “Delivery time” in Delivery fees and stated in your shipping policy. With no time set, it stays hidden.",
        ar: "بمكانها يطلع الوقت اللي حددته بـ«وقت التوصيل» بأجور التوصيل، نفس اللي مكتوب بسياسة التوصيل. إذا ما حددت وقت ما تطلع.",
        ku: "لە شوێنیدا ئەو کاتە دەردەکەوێت کە لە «کاتی گەیاندن» لە کرێی گەیاندن دیاریت کردووە، هەمان ئەوەی لە سیاسەتی گەیاندندا نووسراوە. ئەگەر کات دیاری نەکرابێت، دەرناکەوێت.",
    },
    delivery_time_card: {
        en: "Left empty, it shows the time set under “Delivery time” in Delivery fees. With no time set, the card stays hidden.",
        ar: "إذا خلّيته فاضي يطلع بيه الوقت اللي حددته بـ«وقت التوصيل» بأجور التوصيل، وإذا ما حددت وقت ما تطلع البطاقة.",
        ku: "ئەگەر بەتاڵ بێت، ئەو کاتەی لە «کاتی گەیاندن» لە کرێی گەیاندن دیاریت کردووە دەردەکەوێت. ئەگەر کات دیاری نەکرابێت، کارتەکە دەرناکەوێت.",
    },
    answer_delivery_time: {
        en: "Left empty, the answer is the time set under “Delivery time” in Delivery fees. With no time set, the question stays hidden.",
        ar: "إذا خلّيته فاضي يطلع الجواب من الوقت اللي حددته بـ«وقت التوصيل» بأجور التوصيل، وإذا ما حددت وقت ما يطلع السؤال.",
        ku: "ئەگەر بەتاڵ بێت، وەڵامەکە ئەو کاتەیە کە لە «کاتی گەیاندن» لە کرێی گەیاندن دیاریت کردووە. ئەگەر کات دیاری نەکرابێت، پرسیارەکە دەرناکەوێت.",
    },
    answer_delivery: {
        en: "Left empty, it says the time set under “Delivery time” in Delivery fees, when one is set, and where the delivery fee shows.",
        ar: "إذا خلّيته فاضي يطلع بيه الوقت اللي حددته بـ«وقت التوصيل» بأجور التوصيل، إذا حددت وقت، ووين تطلع أجرة التوصيل.",
        ku: "ئەگەر بەتاڵ بێت، ئەو کاتەی لە «کاتی گەیاندن» لە کرێی گەیاندن دیاریت کردووە، ئەگەر دیاریت کردبێت، و شوێنی دەرکەوتنی کرێی گەیاندن دەڵێت.",
    },
    answer_returns: {
        en: "Left empty, it says your store's return window. With none set, it says how a problem with an order is sorted out, or, while shoppers have no number or email to reach you on, that they can change or cancel an order when you contact them to confirm it.",
        ar: "إذا خلّيته فاضي تطلع بيه مدة الإرجاع المحددة لمتجرك. وإذا ماكو مدة، يطلع شلون تنحل أي مشكلة بالطلب، أو إذا ماكو رقم ولا إيميل يوصلك بيه الزبون، يطلع إنه يكدر يغيّر طلبه أو يلغيه لما تتواصل وياه حتى تأكد الطلب.",
        ku: "ئەگەر بەتاڵ بێت، ماوەی گەڕاندنەوەی فرۆشگاکەت دەڵێت. ئەگەر دیاری نەکرابێت، دەڵێت چۆن کێشەیەکی داواکاری چارەسەر دەکرێت، یان ئەگەر ژمارە یان ئیمەیڵێک نەبێت کە کڕیار پێی پەیوەندیت پێوە بکات، دەڵێت دەتوانێت داواکارییەکەی بگۆڕێت یان هەڵیبوەشێنێتەوە کاتێک پەیوەندی پێوە دەکەیت بۆ دڵنیاکردنەوەی داواکارییەکە.",
    },
    own_delivery_time: {
        en: "Left empty, the time set under “Delivery time” in Delivery fees shows. With no time set, nothing shows.",
        ar: "إذا خلّيته فاضي يطلع الوقت اللي حددته بـ«وقت التوصيل» بأجور التوصيل، وإذا ما حددت وقت ما يطلع شي.",
        ku: "ئەگەر بەتاڵ بێت، ئەو کاتەی لە «کاتی گەیاندن» لە کرێی گەیاندن دیاریت کردووە دەردەکەوێت. ئەگەر کات دیاری نەکرابێت، هیچ دەرناکەوێت.",
    },
    fallback_hours: {
        en: "When a time is set under “Delivery time” in Delivery fees, that time shows instead of this number.",
        ar: "إذا حددت وقت بـ«وقت التوصيل» بأجور التوصيل، يطلع هو بمكان هذا الرقم.",
        ku: "ئەگەر کاتێک لە «کاتی گەیاندن» لە کرێی گەیاندن دیاری کرابێت، ئەو کاتە لە جیاتی ئەم ژمارەیە دەردەکەوێت.",
    },
} as const satisfies Record<PromiseNote, EditorString>;

/**
 * The note under a promise field (`field`, from the section's
 * `promiseFields`) for the value it holds; null when the store shows the
 * value as written. `siblings` are the other fields of the same item.
 */
export function resolvePromiseNote(
    field: PromiseField | undefined,
    value: unknown,
    siblings: Readonly<Record<string, unknown>> | undefined,
    locale: LocaleCode,
): string | null {
    const note = field ? promiseNote(field, value, siblings) : null;
    return note ? t(PROMISE_NOTES[note], locale) : null;
}

/* ── Per-section overrides (labels that need section context) ─────── */

const SECTION_FIELD_META: Record<string, Record<string, SectionFieldWords>> = {
    ...LOOK_SECTION_FIELDS,
    // Generic labels cover the common catalog; a section gets its own
    // entry where its field needs saying in its own words.
    pdp_add_to_cart: {
        note: {
            label: { en: "Line under the button", ar: "سطر جوّه الزر", ku: "دێڕی ژێر دوگمەکە" },
            help: {
                en: "One short line, such as how the order is paid.",
                ar: "سطر قصير، مثل طريقة الدفع.",
                ku: "دێڕێکی کورت، وەک شێوازی پارەدان.",
            },
        },
    },
    delivery_promise: {
        // The card's own times, in the words Delivery fees' times are named.
        own_baghdad_hours: { label: STRINGS.advanced_chrome.ship_time_baghdad_hours },
        own_provinces_hours: { label: STRINGS.advanced_chrome.ship_time_provinces_hours },
    },
};

/* ── Enum value labels (segmented controls / selects) ─────────────── */

const ENUM_VALUE_LABELS: Record<string, EditorString> = {
    ...CATALOGUE_ENUM_LABELS,
    whatsapp: { en: "WhatsApp", ar: "واتساب", ku: "واتساپ" },
    call: { en: "Call", ar: "اتصال", ku: "پەیوەندی" },
    none: { en: "None", ar: "بدون", ku: "هیچ" },
    category_link: { en: "Category link", ar: "رابط تصنيف", ku: "بەستەری پۆل" },
    row: { en: "Small row", ar: "صف صغير", ku: "ڕیزی بچووک" },
    grid: { en: "Grid", ar: "شبكة", ku: "تۆڕ" },
    list: { en: "List", ar: "قائمة", ku: "لیست" },
    carousel: { en: "Carousel", ar: "شريط متحرك", ku: "کارۆسێل" },
    left: { en: "Left", ar: "يسار", ku: "چەپ" },
    right: { en: "Right", ar: "يمين", ku: "ڕاست" },
    center: { en: "Center", ar: "وسط", ku: "ناوەند" },
    auto: { en: "Automatic", ar: "تلقائي", ku: "خۆکار" },
    manual: { en: "Manual", ar: "يدوي", ku: "دەستی" },
    mix: { en: "Mix", ar: "مزيج", ku: "تێکەڵ" },
    newest: { en: "Newest", ar: "الأحدث", ku: "نوێترین" },
    bestsellers: { en: "Bestsellers", ar: "الأكثر مبيعاً", ku: "زۆرترین فرۆش" },
    featured: { en: "Featured", ar: "المميزة", ku: "تایبەتەکان" },
    sale: { en: "On sale", ar: "التخفيضات", ku: "داشکاندن" },
    // product_grid scribble_color palette (S3-08)
    butter: { en: "Butter yellow", ar: "أصفر زبدي", ku: "زەردی کەرەیی" },
    mint: { en: "Mint", ar: "نعناعي", ku: "میوانی" },
    lilac: { en: "Lilac", ar: "بنفسجي فاتح", ku: "وەنەوشەیی کاڵ" },
    sky: { en: "Sky blue", ar: "أزرق سماوي", ku: "شینی ئاسمانی" },
    pink: { en: "Pink", ar: "وردي", ku: "پەمەیی" },
};

/* ── Resolvers ─────────────────────────────────────────────────────── */

/** The legacy humanizer — kept as the universal fallback. */
export function humanizeFieldKey(key: string): string {
    if (!key || key === "root") return "";
    return key
        .replace(/_i18n$/g, "")
        .replace(/_/g, " ")
        .replace(/\bid\b/gi, "ID")
        .replace(/\bcta\b/gi, "CTA")
        .replace(/\burl\b/gi, "URL")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function resolveFieldLabel(
    sectionType: string | undefined,
    key: string,
    locale: LocaleCode,
): string {
    if (!key || key === "root") return "";
    const norm = normalizeKey(key);
    const sectionMeta = sectionType
        ? SECTION_FIELD_META[sectionType]?.[norm]?.label
        : undefined;
    if (sectionMeta) return t(sectionMeta, locale);
    const generic = GENERIC_FIELD_LABELS[norm];
    if (generic) return t(generic, locale);
    return humanizeFieldKey(key);
}

export function resolveFieldHelp(
    sectionType: string | undefined,
    key: string,
    locale: LocaleCode,
): string | null {
    const norm = normalizeKey(key);
    const sectionMeta = sectionType
        ? SECTION_FIELD_META[sectionType]?.[norm]?.help
        : undefined;
    if (sectionMeta) return t(sectionMeta, locale);
    const generic = GENERIC_FIELD_HELP[norm];
    return generic ? t(generic, locale) : null;
}

/** Localized label for an enum OPTION value ("whatsapp" → «واتساب»). */
/** The label for a known option value, or null when it is not one. */
export function knownEnumValueLabel(value: string, locale: LocaleCode): string | null {
    const entry = ENUM_VALUE_LABELS[value.toLowerCase()];
    return entry ? t(entry, locale) : null;
}

/**
 * What "unset" means for an optional choice, when the generic
 * «الافتراضي» would not say it: an unset `metric` shows no live number.
 */
const ENUM_DEFAULT_LABELS: Record<string, Record<LocaleCode, string>> = {
    metric: { en: "No live number", ar: "بدون رقم مباشر", ku: "بێ ژمارەی زیندوو" },
};

export function resolveEnumDefaultLabel(fieldKey: string, locale: LocaleCode): string | null {
    const entry = ENUM_DEFAULT_LABELS[fieldKey];
    return entry ? entry[locale] : null;
}

export function resolveEnumValueLabel(value: string, locale: LocaleCode): string {
    const entry = ENUM_VALUE_LABELS[value.toLowerCase()];
    if (entry) return t(entry, locale);
    return humanizeFieldKey(value);
}

/* ── Conditional fields (UX-18) ────────────────────────────────────
 * Convention: a `<base>_kind` enum controls its `<base>_value` /
 * `<base>_label(_i18n)` dependents. When the kind is "none" (or unset)
 * the dependents are meaningless — hide them instead of showing a
 * WhatsApp-label input for a button that doesn't exist.
 */
export function isFieldEnabledBySiblings(
    key: string,
    siblings: Record<string, unknown> | undefined,
): boolean {
    if (!siblings) return true;
    const m = /^(.+)_(value|label|label_i18n)$/.exec(key);
    if (!m) return true;
    const kindKey = `${m[1]}_kind`;
    if (!(kindKey in siblings)) return true;
    const kind = siblings[kindKey];
    return kind !== undefined && kind !== "" && kind !== "none";
}
