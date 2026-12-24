// The orders-page WhatsApp bot panel (Ali 12-07, concept A «لوحة تحت الزر»):
// the main switch with its status line, one row per automatic message with its
// own switch, time and last-30-day numbers, and the sending hours. Merged into
// the dictionaries like the order WhatsApp strings.

export const ar: Record<string, string> = {
    "orders.bot.title": "الإرسال التلقائي",
    "orders.bot.main": "شغّل أو طفّي الإرسال التلقائي",
    "orders.bot.state.off": "طافي · ماكو رسائل تطلع",
    "orders.bot.state.on": "شغّال",
    "orders.bot.state.onLast": "شغّال · آخر رسالة {when}",
    "orders.bot.state.stuck": "شغّال بس ما دا تطلع رسائل",

    "orders.bot.button.on": "الإرسال التلقائي شغّال · اضغط للإعدادات",
    "orders.bot.button.off": "الإرسال التلقائي طافي · اضغط للإعدادات",
    "orders.bot.button.stuck": "الإرسال التلقائي شغّال بس ما دا تطلع رسائل",

    "orders.bot.problem.demo": "هذا متجر تجريبي، الرسائل ما تطلع للزباين.",
    "orders.bot.problem.not_set_up": "واتساب بعده مو مفعّل لمتجرك. فريق فيرمي يفعّله.",
    "orders.bot.problem.paused": "فريق فيرمي وكّف رسائل متجرك. احجي ويانا حتى نرجّعها.",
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
    "orders.bot.failed.when": "لما مندوب برايم ما يكدر يسلّم",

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
    "orders.bot.timingNote": "التشغيل والتطفية يمشي فوراً. تغيير الوكت يمشي على الطلبات الجديدة.",
    "orders.bot.settingsLink": "كلام الرسائل وقوالبك الخاصة",
    "orders.bot.ownerOnly": "بس صاحب المتجر يغيّر هاي",
    "orders.bot.readFailed": "ما كدرنا نقرا الإعدادات.",
    "orders.bot.retry": "جرّب مرة ثانية",
};
