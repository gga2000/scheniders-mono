// The notification center's strings (round 1, 7 Dec 2026): the bell's kind
// buttons, the «يحتاجك» strip, the richer lines and the side drawer. Merged
// into lib/i18n-ar.ts and lib/i18n-en.ts like the Till strings.
import type { Locale } from "@/lib/i18n";

const en: Record<string, string> = {
    // Kind buttons (lib/notification-kinds.ts)
    "notifications.kind.all": "All",
    "notifications.kind.attention": "Needs you",
    "notifications.kind.new_orders": "New orders",
    "notifications.kind.changes": "Changes",
    "notifications.kind.delivery": "Delivery",
    "notifications.kind.team": "Team",
    "notifications.kind.money": "Money",
    "notifications.kind.other": "Other",
    "notifications.unreadOnly": "Unread only",
    "notifications.openHistory": "Open the full history",
    "notifications.kindEmpty": "Nothing here yet",

    // «يحتاجك» strip
    "notifications.needs.more": "+{count} more",
    "notifications.needs.allClear": "Nothing needs you right now",
    "notifications.needs.waiting": "{count} new orders waiting over 2 hours",
    "notifications.needs.waiting.one": "1 new order waiting over 2 hours",
    "notifications.needs.hide": "Hide until something changes",
    "notifications.action.restock": "Restock",
    "notifications.action.openPrime": "Open Prime",
    "notifications.action.openOrders": "Open them",
    "notifications.action.topUp": "Top up",
    "notifications.action.reply": "Reply",
    "notifications.action.open": "Open",

    // Richer lines
    "notifications.order.moreItems": "+{count} more",
    "notifications.source.storefront": "From the store",
    "notifications.source.whatsapp": "From WhatsApp",
    "notifications.actorWhatsApp": "WhatsApp",
    "notifications.cart.afterReminder": "Came back after the WhatsApp reminder: {name}",
    "notifications.cart.later": "An abandoned cart came back: {name}",

    // Side drawer
    "notifications.drawer.title": "Activity history",
    "notifications.drawer.kinds": "Kinds",
    "notifications.drawer.people": "Who did it",
    "notifications.drawer.everyone": "Everyone",
    "notifications.drawer.search": "Search by order number, customer or phone",
    "notifications.drawer.empty": "Nothing matches these choices",
    "notifications.drawer.close": "Close",
    "notifications.drawer.newOrdersTotal": "Unread new orders",
    "notifications.range.today": "Today",
    "notifications.range.7": "7 days",
    "notifications.range.30": "30 days",
    "notifications.range.90": "90 days",
};

const ar: Record<string, string> = {
    "notifications.kind.all": "الكل",
    "notifications.kind.attention": "يحتاجك",
    "notifications.kind.new_orders": "طلبات جديدة",
    "notifications.kind.changes": "تغييرات",
    "notifications.kind.delivery": "التوصيل",
    "notifications.kind.team": "الفريق",
    "notifications.kind.money": "الفلوس",
    "notifications.kind.other": "غيرها",
    "notifications.unreadOnly": "غير المقروءة بس",
    "notifications.openHistory": "افتح السجل كامل",
    "notifications.kindEmpty": "ماكو شي هنا بعد",

    "notifications.needs.more": "+{count} غيرها",
    "notifications.needs.allClear": "ماكو شي يحتاجك هسه",
    "notifications.needs.waiting": "{count} طلب جديد ينتظر من أكثر من ساعتين",
    "notifications.needs.waiting.one": "طلب جديد ينتظر من أكثر من ساعتين",
    "notifications.needs.waiting.two": "طلبين جداد ينتظرون من أكثر من ساعتين",
    "notifications.needs.waiting.few": "{count} طلبات جديدة تنتظر من أكثر من ساعتين",
    "notifications.needs.waiting.many": "{count} طلب جديد ينتظر من أكثر من ساعتين",
    "notifications.needs.hide": "شيله لحد ما يصير شي جديد",
    "notifications.action.restock": "زوّد المخزون",
    "notifications.action.openPrime": "افتح برايم",
    "notifications.action.openOrders": "افتحها",
    "notifications.action.topUp": "اشحن",
    "notifications.action.reply": "رد",
    "notifications.action.open": "شوف",

    "notifications.order.moreItems": "+{count} غيرها",
    "notifications.source.storefront": "من المتجر",
    "notifications.source.whatsapp": "من واتساب",
    "notifications.actorWhatsApp": "واتساب",
    "notifications.cart.afterReminder": "رجع بعد تذكير الواتساب: {name}",
    "notifications.cart.later": "رجعت سلة متروكة: {name}",

    "notifications.drawer.title": "سجل النشاطات",
    "notifications.drawer.kinds": "الأنواع",
    "notifications.drawer.people": "منو سوّاها",
    "notifications.drawer.everyone": "الكل",
    "notifications.drawer.search": "ابحث برقم الطلب أو اسم الزبون أو الموبايل",
    "notifications.drawer.empty": "ماكو شي بهالاختيار",
    "notifications.drawer.close": "سدّ",
    "notifications.drawer.newOrdersTotal": "الطلبات الجديدة الما انقرت",
    "notifications.range.today": "اليوم",
    "notifications.range.7": "7 أيام",
    "notifications.range.30": "30 يوم",
    "notifications.range.90": "90 يوم",
};

export function notificationCenterTranslations(locale: Locale): Record<string, string> {
    return locale === "ar" ? ar : en;
}
