// The order card's WhatsApp strip (Minors #3, Ali 12-06, concept A «خطوات»):
// three steps, one caption, and the message list one click away. Merged into
// the dictionaries like the order history strings.
import type { Locale } from "@/lib/i18n";

const en: Record<string, string> = {
    "orders.wa.step.confirmation": "Confirm",
    "orders.wa.step.reminder": "Reminder",
    "orders.wa.step.discount": "Discount",
    "orders.wa.step.discountPct": "Discount {pct}%",

    "orders.wa.title.confirmation": "Confirmation",
    "orders.wa.title.reminder": "Reminder",
    "orders.wa.title.discount": "Discount",
    "orders.wa.title.deliveryUpdate": "Delivery notice",
    "orders.wa.title.cartRecovery": "Cart reminder",
    "orders.wa.title.chat": "WhatsApp chat",
    "orders.wa.title.other": "WhatsApp message",

    "orders.wa.bot": "Auto-send",
    "orders.wa.someone": "A teammate",

    "orders.wa.when.now": "now",
    "orders.wa.when.tomorrow": "tomorrow {time}",
    "orders.wa.when.yesterday": "yesterday {time}",
    "orders.wa.when.date": "{date} {time}",

    "orders.wa.fail.no_whatsapp": "number doesn't get WhatsApp",
    "orders.wa.fail.meta_held": "WhatsApp held it back",
    "orders.wa.fail.bad_number": "wrong number",
    "orders.wa.fail.send_error": "didn't go out from our side",

    "orders.wa.cap.arrived": "{step} arrived",
    "orders.wa.cap.arrivedNext": "{step} arrived · {next} {when}",
    "orders.wa.cap.notDelivered": "Sent {time} · not arrived yet",
    "orders.wa.cap.byPerson": "{step} by {name} · {time}",
    "orders.wa.cap.failed": "{step} didn't arrive · {reason}",
    "orders.wa.cap.call": "No answer yet · call them",
    "orders.wa.cap.due": "Time for the {step} · send it",
    "orders.wa.cap.text": "Customer wrote · read it",
    "orders.wa.cap.chat": "{name} messaged them · {time}",
    "orders.wa.cap.other": "{title} · {time}",

    "orders.wa.done.confirmedWa": "Confirmed on WhatsApp · {time}",
    "orders.wa.done.confirmedAfter": "Confirmed after the {step} · {time}",
    "orders.wa.done.cancelledWa": "Cancelled on WhatsApp · {time}",
    "orders.wa.done.cancelledAfter": "Cancelled after the {step} · {time}",
    "orders.wa.done.confirmedBy": "Confirmed by {name} · {time}",
    "orders.wa.done.cancelledBy": "Cancelled by {name} · {time}",
    "orders.wa.done.confirmedAuto": "Confirmed automatically · {time}",
    "orders.wa.done.cancelledAuto": "Cancelled automatically · {time}",
    "orders.wa.done.arrived": "{title} arrived · {time}",
    "orders.wa.done.sent": "{title} sent · {time}",
    "orders.wa.done.failed": "{title} didn't arrive · {reason}",
    "orders.wa.done.text": "Customer wrote · {time}",
    "orders.wa.done.pressed": "Customer pressed “{button}” · {time}",

    "orders.wa.chip.sent": "Sent {time}",
    "orders.wa.chip.delivered": "Arrived {time}",
    "orders.wa.chip.read": "Read {time}",
    "orders.wa.chip.failed": "Didn't arrive · {reason}",
    "orders.wa.chip.phone": "Sent from their phone {time}",
    "orders.wa.chip.upcoming": "Goes {when}",
    "orders.wa.chip.due": "Due {when}",
    "orders.wa.chip.later": "After the reminder",

    "orders.wa.reply.pressed": "Customer pressed “{button}”",
    "orders.wa.reply.wrote": "Customer wrote",
    "orders.wa.reply.confirmed": "Order confirmed",
    "orders.wa.reply.cancelled": "Order cancelled",

    "orders.wa.panel.title": "WhatsApp messages",
    "orders.wa.panel.open": "See the WhatsApp messages",
    "orders.wa.panel.close": "Close",
    "orders.wa.panel.readNote": "“Read” won't show if the customer turned read receipts off.",
    "orders.wa.panel.history": "Order history",
    "orders.wa.panel.loadFailed": "Couldn't load the messages.",
};

const ar: Record<string, string> = {
    "orders.wa.step.confirmation": "التأكيد",
    "orders.wa.step.reminder": "التذكير",
    "orders.wa.step.discount": "الخصم",
    "orders.wa.step.discountPct": "الخصم {pct}%",

    "orders.wa.title.confirmation": "التأكيد",
    "orders.wa.title.reminder": "التذكير",
    "orders.wa.title.discount": "الخصم",
    "orders.wa.title.deliveryUpdate": "تنبيه التوصيل",
    "orders.wa.title.cartRecovery": "تذكير السلة",
    "orders.wa.title.chat": "محادثة واتساب",
    "orders.wa.title.other": "إشعار واتساب",

    "orders.wa.bot": "الإرسال التلقائي",
    "orders.wa.someone": "موظف",

    "orders.wa.when.now": "هسه",
    "orders.wa.when.tomorrow": "باچر {time}",
    "orders.wa.when.yesterday": "البارحة {time}",
    "orders.wa.when.date": "{date} {time}",

    "orders.wa.fail.no_whatsapp": "الرقم ما يستلم واتساب",
    "orders.wa.fail.meta_held": "واتساب ما سلّمها",
    "orders.wa.fail.bad_number": "الرقم غلط",
    "orders.wa.fail.send_error": "ما اندزت من عدنا",

    "orders.wa.cap.arrived": "وصله {step}",
    "orders.wa.cap.arrivedNext": "وصله {step} · {next} {when}",
    "orders.wa.cap.notDelivered": "اندز {time} · بعده ما وصل",
    "orders.wa.cap.byPerson": "{step} من {name} · {time}",
    "orders.wa.cap.failed": "ما وصل {step} · {reason}",
    "orders.wa.cap.call": "بعده ما أكد · اتصل بيه",
    "orders.wa.cap.due": "صار وقت {step} · دزه",
    "orders.wa.cap.text": "الزبون كتب رسالة · اقراها",
    "orders.wa.cap.chat": "{name} راسله · {time}",
    "orders.wa.cap.other": "{title} · {time}",

    "orders.wa.done.confirmedWa": "أكد بالواتساب · {time}",
    "orders.wa.done.confirmedAfter": "أكد بعد {step} · {time}",
    "orders.wa.done.cancelledWa": "لغى بالواتساب · {time}",
    "orders.wa.done.cancelledAfter": "لغى بعد {step} · {time}",
    "orders.wa.done.confirmedBy": "أكّد: {name} · {time}",
    "orders.wa.done.cancelledBy": "لغى: {name} · {time}",
    "orders.wa.done.confirmedAuto": "تأكد تلقائياً · {time}",
    "orders.wa.done.cancelledAuto": "انلغى تلقائياً · {time}",
    "orders.wa.done.arrived": "وصله {title} · {time}",
    "orders.wa.done.sent": "اندز {title} · {time}",
    "orders.wa.done.failed": "ما وصل {title} · {reason}",
    "orders.wa.done.text": "الزبون كتب رسالة · {time}",
    "orders.wa.done.pressed": "الزبون ضغط «{button}» · {time}",

    "orders.wa.chip.sent": "اندز {time}",
    "orders.wa.chip.delivered": "وصل {time}",
    "orders.wa.chip.read": "قراه {time}",
    "orders.wa.chip.failed": "ما وصل · {reason}",
    "orders.wa.chip.phone": "اندز من موبايله {time}",
    "orders.wa.chip.upcoming": "راح يندز {when}",
    "orders.wa.chip.due": "وقته {when}",
    "orders.wa.chip.later": "بعد التذكير",

    "orders.wa.reply.pressed": "الزبون ضغط «{button}»",
    "orders.wa.reply.wrote": "الزبون كتب",
    "orders.wa.reply.confirmed": "الطلب صار مؤكد",
    "orders.wa.reply.cancelled": "الطلب انلغى",

    "orders.wa.panel.title": "رسائل الواتساب",
    "orders.wa.panel.open": "شوف رسائل الواتساب",
    "orders.wa.panel.close": "سدّ",
    "orders.wa.panel.readNote": "«قراه» ما يبين إذا الزبون مطفي علامة القراءة.",
    "orders.wa.panel.history": "سجل الطلب",
    "orders.wa.panel.loadFailed": "ما كدرنا نجيب الرسائل.",
};

export function orderWhatsAppTranslations(locale: Locale): Record<string, string> {
    return locale === "ar" ? ar : en;
}
