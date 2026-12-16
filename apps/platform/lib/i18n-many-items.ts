// Orders with many pieces (Ali, 16 Dec 2026, round 1 of the many-item board):
// the card's piece count and product peek, the size grid in New order, the
// short-line marks with their three ways out, and partial delivery in one tap.
// Merged into lib/i18n.ts like the other split dictionaries.
import type { Locale } from "@/lib/i18n";

const en: Record<string, string> = {
    "manyItems.peek.open": "See every product in this order",
    "manyItems.peek.title": "Every product",
    "manyItems.peek.pieces": "{count} pcs",
    "manyItems.door.title": "What did the customer keep?",
    "manyItems.door.desc": "Click each piece that came back with the courier. It moves to the return list.",
    "manyItems.door.cash": "Courier collects {now} (label said {before})",
    "manyItems.door.open": "Partial delivery: pick what came back",
    "manyItems.short.card": "Out",
    "manyItems.short.tip": "Not enough on the shelf for this line",
    "manyItems.short.window": "Not on the shelf",
    "manyItems.short.left": "Only {count} free on the shelf",
    "manyItems.short.swap": "Swap the size",
    "manyItems.short.swapNone": "No other size has enough",
    "manyItems.short.swapLeft": "{count} free",
    "manyItems.short.drop": "Take it out of the order",
    "manyItems.short.dropHint": "The total drops by {amount}",
    "manyItems.short.later": "Send the rest now, this one later",
    "manyItems.short.laterHint": "A new order opens with it for the same customer",
    "manyItems.short.laterNote": "Rest of order #{id}",
    "manyItems.short.saveHint": "Nothing is saved until you press Save",
    "manyItems.size.more": "One more {size}",
    "manyItems.size.less": "One less {size}",
};

const ar: Record<string, string> = {
    "manyItems.peek.open": "شوف كل منتجات الطلب",
    "manyItems.peek.title": "كل المنتجات",
    "manyItems.peek.pieces": "{count} قطعة",
    "manyItems.door.title": "شنو استلم الزبون؟",
    "manyItems.door.desc": "اضغط على كل قطعة رجعت ويا المندوب، تنتقل لقائمة المرتجع.",
    "manyItems.door.cash": "المندوب يستلم {now} (الملصق كان {before})",
    "manyItems.door.open": "تسليم جزئي: اختار شنو رجع",
    "manyItems.short.card": "ماكو",
    "manyItems.short.tip": "الرف ما يكفي هذا المنتج",
    "manyItems.short.window": "ماكو بالرف",
    "manyItems.short.left": "بالرف {count} بس",
    "manyItems.short.swap": "بدّل القياس",
    "manyItems.short.swapNone": "ماكو قياس ثاني يكفي",
    "manyItems.short.swapLeft": "{count} موجود",
    "manyItems.short.drop": "شيله من الطلب",
    "manyItems.short.dropHint": "المجموع ينزل {amount}",
    "manyItems.short.later": "دز الباقي هسه وهذا بعدين",
    "manyItems.short.laterHint": "ينفتح طلب جديد بيه لنفس الزبون",
    "manyItems.short.laterNote": "باقي الطلب #{id}",
    "manyItems.short.saveHint": "ما ينحفظ شي إلا لما تضغط حفظ",
    "manyItems.size.more": "زيد وحدة {size}",
    "manyItems.size.less": "نقّص وحدة {size}",
};

export function manyItemsTranslations(locale: Locale): Record<string, string> {
    return locale === "ar" ? ar : en;
}
