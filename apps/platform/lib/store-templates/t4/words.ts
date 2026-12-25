// Words every t4 shop starts with. They say only what every store on the
// platform does, so a new shop promises nothing its owner has not set.

import type { I18nString } from "@scheniders/shared";
import type { ContentPack, PackFaqItem } from "../content-packs/types";

export const TRUST: ContentPack["trust"] = [
    { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
    { ar: "يوصلك لباب البيت", en: "Door delivery", ku: "دەگاتە بەر دەرگاکەت" },
    { ar: "تتابع طلبك برقمه", en: "Track your order", ku: "بەدواداچوونی داواکاری" },
    { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order", ku: "پێش داواکردن پرسیار بکە" },
];

export const POLICIES: ContentPack["pdp_policies"] = [
    {
        title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
        body_i18n: {
            ar: "تدفع كاش للمندوب لما يوصلك طلبك. ما تدفع شي مقدماً.",
            en: "You pay the courier in cash when your order arrives. Nothing up front.",
            ku: "کاتێک داواکارییەکەت دەگات بە کاش پارە بە نێردەرەکە دەدەیت. هیچ پێشەکییەک نادەیت.",
        },
    },
    {
        title_i18n: { ar: "التوصيل", en: "Delivery", ku: "گەیاندن" },
        body_i18n: {
            ar: "أجرة التوصيل لمحافظتك تنعرض قبل ما تأكد طلبك.",
            en: "The delivery fee for your governorate shows before you confirm your order.",
            ku: "کرێی گەیاندن بۆ پارێزگاکەت پێش دڵنیاکردنەوەی داواکارییەکەت پیشان دەدرێت.",
        },
    },
];

export const FAQ: PackFaqItem[] = [
    {
        q_i18n: { ar: "أكدر أدفع عند الاستلام؟", en: "Can I pay on delivery?", ku: "دەتوانم لە کاتی وەرگرتن پارە بدەم؟" },
        a_i18n: {
            ar: "نعم، تدفع كاش للمندوب لما يوصلك طلبك.",
            en: "Yes, you pay the courier in cash when your order arrives.",
            ku: "بەڵێ، کاتێک داواکارییەکەت دەگات بە کاش پارە بە نێردەرەکە دەدەیت.",
        },
    },
    {
        q_i18n: { ar: "شكد أجرة التوصيل؟", en: "How much is delivery?", ku: "کرێی گەیاندن چەندە؟" },
        a_i18n: {
            ar: "حسب محافظتك، وتشوفها بصفحة الطلب قبل ما تأكد.",
            en: "It depends on your governorate, and you see it on the order page before you confirm.",
            ku: "بەپێی پارێزگاکەت، و لە پەڕەی داواکاری پێش دڵنیاکردنەوە دەیبینیت.",
        },
    },
];

export const ORDER_FAQ: PackFaqItem[] = [
    {
        q_i18n: { ar: "شلون أتابع طلبي؟", en: "How do I track my order?", ku: "چۆن بەدواداچوون بۆ داواکارییەکەم بکەم؟" },
        a_i18n: {
            ar: "من صفحة تتبع الطلب برقم هاتفك ورقم الطلب.",
            en: "From the order tracking page, with your phone number and order number.",
            ku: "لە پەڕەی بەدواداچوونی داواکاری، بە ژمارەی مۆبایل و ژمارەی داواکارییەکەت.",
        },
    },
    {
        q_i18n: { ar: "أكدر أغيّر طلبي؟", en: "Can I change my order?", ku: "دەتوانم داواکارییەکەم بگۆڕم؟" },
        a_i18n: {
            ar: "راسلنا بأقرب وقت، قبل ما يطلع للتوصيل.",
            en: "Message us as soon as you can, before it leaves for delivery.",
            ku: "هەرچی زووە نامەمان بۆ بنێرە، پێش ئەوەی بۆ گەیاندن بڕوات.",
        },
    },
];

export const MAY_LIKE: I18nString = { ar: "ممكن يعجبك", en: "You may also like", ku: "لەوانەیە بەدڵت بێت" };
export const ADD_TO_CART: I18nString = { ar: "ضيف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" };
export const ORDER_WHATSAPP: I18nString = { ar: "اطلب عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" };
