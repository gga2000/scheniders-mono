// The orders-page WhatsApp bot panel (Ali 12-07, concept A «لوحة تحت الزر»):
// the main switch with its status line, one row per automatic message with its
// own switch, time and last-30-day numbers, and the sending hours. Merged into
// the dictionaries like the order WhatsApp strings.
import type { Locale } from "@/lib/i18n";

const en: Record<string, string> = {
    "orders.bot.title": "Auto-send",
    "orders.bot.main": "Turn auto-send on or off",
    "orders.bot.state.off": "Off · nothing goes out",
    "orders.bot.state.on": "On",
    "orders.bot.state.onLast": "On · last message {when}",
    "orders.bot.state.stuck": "On, but nothing is going out",

    "orders.bot.button.on": "Auto-send is on · click for settings",
    "orders.bot.button.off": "Auto-send is off · click for settings",
    "orders.bot.button.stuck": "Auto-send is on, but nothing is going out",

    "orders.bot.problem.demo": "This is a demo shop: messages don't go to customers.",
    "orders.bot.problem.not_set_up": "WhatsApp isn't switched on for your shop yet. Fermi's team switches it on.",
    "orders.bot.problem.paused": "Fermi's team paused your shop's messages. Talk to us to turn them back on.",
    "orders.bot.problem.wallet_empty": "The wallet is empty, so no messages go out.",
    "orders.bot.problem.trial_cap": "Your trial messages are used up. Subscribe to send again.",
    "orders.bot.problem.failing": "The last {count} messages didn't go out. Talk to us so we can check why.",
    "orders.bot.action.topUp": "Top up wallet",
    "orders.bot.action.plans": "See plans",

    "orders.bot.confirmation.name": "Confirmation",
    "orders.bot.confirmation.when": "As soon as a store order comes in",
    "orders.bot.reminder.name": "Reminder",
    "orders.bot.reminder.when": "After the order, if they haven't confirmed",
    "orders.bot.reminder.afterManual": "Confirmation is off, so it goes only after a confirmation you send from the app",
    "orders.bot.discount.name": "Discount",
    "orders.bot.discount.when": "After the reminder, if they haven't confirmed",
    "orders.bot.discount.noReminder": "The reminder is off, so it goes {count} hours after the order",
    "orders.bot.failed.name": "Couldn't deliver",
    "orders.bot.failed.when": "When the Prime driver can't hand it over",

    "orders.bot.after": "after {count} hours",
    "orders.bot.menu.fromOrder": "From the order",
    "orders.bot.menu.fromReminder": "From the reminder",
    "orders.bot.menu.percent": "Discount",

    "orders.bot.stats.confirmed": "Last 30 days: {sent} sent · {confirmed} confirmed after",
    "orders.bot.stats.sent": "Last 30 days: {sent} sent",

    "orders.bot.hours.title": "Sending hours",
    "orders.bot.hours.to": "to",
    "orders.bot.hours.from": "From",
    "orders.bot.hours.until": "Until",
    "orders.bot.hours.hint": "Reminders and discounts don't go out at night. If one falls at night, it waits for the morning.",
    "orders.bot.timingNote": "Switches work at once. A new time applies to new orders.",
    "orders.bot.settingsLink": "Message wording and your own templates",
    "orders.bot.ownerOnly": "Only the shop owner can change these",
    "orders.bot.readFailed": "Couldn't read the settings.",
    "orders.bot.retry": "Try again",
};

const ar: Record<string, string> = {
    "orders.bot.title": "الإرسال التلقائي",
    "orders.bot.main": "شغّل أو طفّي الإرسال التلقائي",
    "orders.bot.state.off": "طافي · ماكو رسائل تطلع",
    "orders.bot.state.on": "شغّال",
    "orders.bot.state.onLast": "شغّال · آخر رسالة {when}",
    "orders.bot.state.stuck": "شغّال بس ما دا تطلع رسائل",

    "orders.bot.button.on": "الإرسال التلقائي شغّال · اضغط للإعدادات",
    "orders.bot.button.off": "الإرسال التلقائي طافي · اضغط للإعدادات",
    "orders.bot.button.stuck": "الإرسال التلقائي شغّال بس ما دا تطلع رسائل",

    "orders.bot.problem.demo": "هذا متجر تجريبي، الرسائل ما تطلع للزبائن.",
    "orders.bot.problem.not_set_up": "الواتساب بعده ما مفعّل لمتجرك. فريق Fermi يفعّله.",
    "orders.bot.problem.paused": "فريق Fermi وكّف رسائل متجرك. احجي ويانا حتى نرجّعها.",
    "orders.bot.problem.wallet_empty": "رصيد المحفظة خلص، فالرسائل ما دا تطلع.",
    "orders.bot.problem.trial_cap": "خلصت رسائل التجربة. اشترك حتى ترجع الرسائل تطلع.",
    "orders.bot.problem.failing": "آخر {count} رسائل ما طلعت. احجي ويانا حتى نشوف السبب.",
    "orders.bot.action.topUp": "اشحن المحفظة",
    "orders.bot.action.plans": "شوف الباقات",

    "orders.bot.confirmation.name": "التأكيد",
    "orders.bot.confirmation.when": "أول ما يوصل طلب من المتجر",
    "orders.bot.reminder.name": "التذكير",
    "orders.bot.reminder.when": "من وكت الطلب، للي بعده ما أكد",
    "orders.bot.reminder.afterManual": "التأكيد طافي، فيطلع بس ورا تأكيد تدزه انت من التطبيق",
    "orders.bot.discount.name": "الخصم",
    "orders.bot.discount.when": "من التذكير، للي بعده ما أكد",
    "orders.bot.discount.noReminder": "التذكير طافي، فيطلع بعد {count} ساعة من وكت الطلب",
    "orders.bot.discount.noReminder.two": "التذكير طافي، فيطلع بعد ساعتين من وكت الطلب",
    "orders.bot.discount.noReminder.few": "التذكير طافي، فيطلع بعد {count} ساعات من وكت الطلب",
    "orders.bot.discount.noReminder.many": "التذكير طافي، فيطلع بعد {count} ساعة من وكت الطلب",
    "orders.bot.failed.name": "ما انوصل",
    "orders.bot.failed.when": "لما مندوب Prime ما يكدر يسلّم",

    "orders.bot.after": "بعد {count} ساعة",
    "orders.bot.after.two": "بعد ساعتين",
    "orders.bot.after.few": "بعد {count} ساعات",
    "orders.bot.after.many": "بعد {count} ساعة",
    "orders.bot.menu.fromOrder": "من وكت الطلب",
    "orders.bot.menu.fromReminder": "من وكت التذكير",
    "orders.bot.menu.percent": "نسبة الخصم",

    "orders.bot.stats.confirmed": "آخر 30 يوم: {sent} · {confirmed} أكدوا بعده",
    "orders.bot.stats.sent": "آخر 30 يوم: {sent} اندزت",

    "orders.bot.hours.title": "ساعات الإرسال",
    "orders.bot.hours.to": "إلى",
    "orders.bot.hours.from": "من الساعة",
    "orders.bot.hours.until": "لحد الساعة",
    "orders.bot.hours.hint": "التذكير والخصم ما يطلعون بالليل. إذا صار وكتهم بالليل، ينتظرون للصبح.",
    "orders.bot.timingNote": "المفاتيح تمشي فوراً. تغيير الوكت يمشي على الطلبات الجديدة.",
    "orders.bot.settingsLink": "كلام الرسائل وقوالبك الخاصة",
    "orders.bot.ownerOnly": "بس صاحب المتجر يغيّر هاي",
    "orders.bot.readFailed": "ما كدرنا نقرا الإعدادات.",
    "orders.bot.retry": "جرّب مرة ثانية",
};

export function autoSendTranslations(locale: Locale): Record<string, string> {
    return locale === "ar" ? ar : en;
}
