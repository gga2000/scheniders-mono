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

    "orders.wa.done.confirmedWa": "Confirmed on WhatsApp",
    "orders.wa.done.confirmedAfter": "Confirmed after the {step}",
    "orders.wa.done.cancelledWa": "Cancelled on WhatsApp",
    "orders.wa.done.cancelledAfter": "Cancelled after the {step}",
    "orders.wa.done.confirmedBy": "Confirmed by {name}",
    "orders.wa.done.cancelledBy": "Cancelled by {name}",
    "orders.wa.done.confirmedAuto": "Confirmed automatically",
    "orders.wa.done.cancelledAuto": "Cancelled automatically",
    "orders.wa.done.arrived": "{title} arrived",
    "orders.wa.done.sent": "{title} sent",
    "orders.wa.done.failed": "{title} didn't arrive",
    "orders.wa.done.text": "Customer wrote",
    "orders.wa.done.pressed": "Customer pressed “{button}”",

    "orders.wa.chip.delivered": "Arrived {time}",
    "orders.wa.chip.read": "Read {time}",
    "orders.wa.chip.upcoming": "Goes {when}",
    "orders.wa.chip.due": "Due {when}",
    "orders.wa.chip.later": "After the reminder",

    "orders.wa.reply.pressed": "Customer pressed “{button}”",
    "orders.wa.reply.wrote": "Customer wrote",

    "orders.wa.panel.title": "WhatsApp messages",
    "orders.wa.panel.open": "See the WhatsApp messages",
    "orders.wa.panel.readNote": "“Read” won't show if the customer turned read receipts off.",
    "orders.wa.panel.history": "Order history",

    "orders.wa.state.sent": "Sent",
    "orders.wa.state.delivered": "Arrived",
    "orders.wa.state.read": "Read",
    "orders.wa.state.failed": "Didn't arrive",
    "orders.wa.state.phone": "From their phone",

    "orders.wa.hero.waiting": "No answer yet",
    "orders.wa.hero.call": "Call them",
    "orders.wa.hero.callSub": "No answer to the messages",
    "orders.wa.hero.text": "The customer wrote",
    "orders.wa.hero.textSub": "Read it below",
    "orders.wa.hero.failed": "The {step} didn't arrive",
    "orders.wa.hero.due": "Time for the {step}",
    "orders.wa.hero.dueSub": "Send it from the WhatsApp button",
    "orders.wa.panel.close": "Close",
    // The line on an order WhatsApp has not touched (Ali 12-07, a line on every card).
    "orders.wa.quiet.coming": "Confirmation on its way",
    "orders.wa.quiet.unsent": "Confirmation not sent yet",
    "orders.wa.quiet.chat": "Ordered in a WhatsApp chat",
    "orders.wa.quiet.none": "No WhatsApp sent",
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

    "orders.wa.done.confirmedWa": "أكد بالواتساب",
    "orders.wa.done.confirmedAfter": "أكد بعد {step}",
    "orders.wa.done.cancelledWa": "لغى بالواتساب",
    "orders.wa.done.cancelledAfter": "لغى بعد {step}",
    "orders.wa.done.confirmedBy": "أكّد: {name}",
    "orders.wa.done.cancelledBy": "لغى: {name}",
    "orders.wa.done.confirmedAuto": "تأكد تلقائياً",
    "orders.wa.done.cancelledAuto": "انلغى تلقائياً",
    "orders.wa.done.arrived": "وصله {title}",
    "orders.wa.done.sent": "اندز {title}",
    "orders.wa.done.failed": "ما وصل {title}",
    "orders.wa.done.text": "الزبون كتب رسالة",
    "orders.wa.done.pressed": "الزبون ضغط «{button}»",

    "orders.wa.chip.delivered": "وصل {time}",
    "orders.wa.chip.read": "قراه {time}",
    "orders.wa.chip.upcoming": "راح يندز {when}",
    "orders.wa.chip.due": "وقته {when}",
    "orders.wa.chip.later": "بعد التذكير",

    "orders.wa.reply.pressed": "الزبون ضغط «{button}»",
    "orders.wa.reply.wrote": "الزبون كتب",

    "orders.wa.panel.title": "رسائل الواتساب",
    "orders.wa.panel.open": "شوف رسائل الواتساب",
    "orders.wa.panel.readNote": "«قراه» ما يبين إذا الزبون مطفي علامة القراءة.",
    "orders.wa.panel.history": "سجل الطلب",

    "orders.wa.state.sent": "اندز",
    "orders.wa.state.delivered": "وصل",
    "orders.wa.state.read": "قراه",
    "orders.wa.state.failed": "ما وصل",
    "orders.wa.state.phone": "من موبايله",

    "orders.wa.hero.waiting": "بعده ما أكد",
    "orders.wa.hero.call": "اتصل بيه",
    "orders.wa.hero.callSub": "ما رد على الرسائل",
    "orders.wa.hero.text": "الزبون كتب رسالة",
    "orders.wa.hero.textSub": "اقراها جوه",
    "orders.wa.hero.failed": "ما وصل {step}",
    "orders.wa.hero.due": "صار وقت {step}",
    "orders.wa.hero.dueSub": "دزه من زر الواتساب",
    "orders.wa.panel.close": "سدّ",
    "orders.wa.quiet.coming": "التأكيد بالطريق",
    "orders.wa.quiet.unsent": "بعده ما انرسل التأكيد",
    "orders.wa.quiet.chat": "انطلب بمحادثة الواتساب",
    "orders.wa.quiet.none": "ما انرسل له واتساب",
};

export function orderWhatsAppTranslations(locale: Locale): Record<string, string> {
    return locale === "ar" ? ar : en;
}
