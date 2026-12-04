// The Fermi Android app (Ali, 4 Dec 2026): the install page (/android), the
// Settings card with its QR, and the per-phone ringing switch. Merged into
// lib/i18n.ts like the other split dictionaries.
import type { Locale } from "@/lib/i18n";

const en: Record<string, string> = {
    // Settings, on a computer or a browser: get the app.
    "androidApp.card.title": "Fermi app for Android",
    "androidApp.card.body": "Every new order rings on your phone with its own sound, and its card follows the order to delivery.",
    "androidApp.card.scan": "Scan with your phone's camera",
    "androidApp.card.qrLabel": "Code that opens the Fermi app download",
    "androidApp.card.openLink": "Open the download page",

    // Settings, inside the app: this phone's switch.
    "androidApp.ring.title": "Ring for new orders on this phone",
    "androidApp.ring.desc": "Everyone in the team rings. This turns it off for you only.",
    "androidApp.ring.failed": "We couldn't save that. Try again.",
    "androidApp.ring.test": "Test ring",
    "androidApp.ring.testSent": "Sent. Your phone rings in a few seconds.",
    "androidApp.ring.testNotReady": "This phone can't ring yet. Close Fermi and open it again.",
    "androidApp.ring.testFailed": "We couldn't send the test. Try again.",

    // The install page.
    "androidApp.page.title": "New orders ring on your phone",
    "androidApp.page.lede": "The Fermi app rings with its own sound for every new order, then shows each step on the same card: confirmed, with the courier, delivered.",
    "androidApp.page.download": "Download the app",
    "androidApp.page.requirement": "Android 7 or newer",
    "androidApp.page.step1Title": "Download",
    "androidApp.page.step1": "Press Download the app, then Open when it finishes.",
    "androidApp.page.step2Title": "Allow",
    "androidApp.page.step2": "If your phone asks, press Settings, switch on \"Allow from this source\", then go back.",
    "androidApp.page.step3Title": "Install and test",
    "androidApp.page.step3": "Press Install, open Fermi, press Test ring, then sign in once.",
    "androidApp.page.dialogOpen": "Open",
    "androidApp.page.dialogTitle": "Install this app?",
    "androidApp.page.dialogBody": "For your security, your phone doesn't allow installs from this source.",
    "androidApp.page.dialogSettings": "Settings",
    "androidApp.page.dialogCancel": "Cancel",
    "androidApp.page.testRing": "Test ring",
    "androidApp.page.trust": "The app is made by Fermi. It opens the same account you use on the computer.",
    "androidApp.page.iphone": "iPhone: not yet. Keep using Fermi in Safari for now.",
};

const ar: Record<string, string> = {
    "androidApp.card.title": "تطبيق Fermi للأندرويد",
    "androidApp.card.body": "كل طلب جديد يرن على موبايلك بصوته الخاص، وبطاقته تتبع الطلب لحد ما يوصل.",
    "androidApp.card.scan": "صوّر الرمز بكامرة موبايلك",
    "androidApp.card.qrLabel": "رمز يفتح تنزيل تطبيق Fermi",
    "androidApp.card.openLink": "افتح صفحة التنزيل",

    "androidApp.ring.title": "رنّ الطلبات الجديدة على هذا الموبايل",
    "androidApp.ring.desc": "الكل بالفريق يرنلهم. هذا يطفيه عندك بس.",
    "androidApp.ring.failed": "ما كدرنا نحفظ. جرّب مرة ثانية.",
    "androidApp.ring.test": "جرّب الرنة",
    "androidApp.ring.testSent": "انبعثت. موبايلك يرن خلال ثواني.",
    "androidApp.ring.testNotReady": "هذا الموبايل بعده ما يكدر يرن. سدّ Fermi وافتحه مرة ثانية.",
    "androidApp.ring.testFailed": "ما كدرنا نبعث التجربة. جرّب مرة ثانية.",

    "androidApp.page.title": "خلّي الطلبات ترن على موبايلك",
    "androidApp.page.lede": "تطبيق Fermi يرن بصوته الخاص لكل طلب جديد، وبعدين يبيّن كل خطوة على نفس البطاقة: تأكّد، عند المندوب، وصل.",
    "androidApp.page.download": "نزّل التطبيق",
    "androidApp.page.requirement": "أندرويد 7 أو أحدث",
    "androidApp.page.step1Title": "نزّل",
    "androidApp.page.step1": "اضغط «نزّل التطبيق»، ومن يخلص اضغط «فتح».",
    "androidApp.page.step2Title": "اسمح",
    "androidApp.page.step2": "إذا الموبايل سألك، اضغط «الإعدادات» وشغّل «السماح من هذا المصدر»، وارجع.",
    "androidApp.page.step3Title": "ثبّت وجرّب",
    "androidApp.page.step3": "اضغط «تثبيت»، افتح Fermi، اضغط «جرّب الرنة» وبعدين سجّل دخول مرة وحدة.",
    "androidApp.page.dialogOpen": "فتح",
    "androidApp.page.dialogTitle": "تثبّت هذا التطبيق؟",
    "androidApp.page.dialogBody": "لأمانك، موبايلك ما يسمح بتثبيت تطبيقات من هذا المصدر.",
    "androidApp.page.dialogSettings": "الإعدادات",
    "androidApp.page.dialogCancel": "إلغاء",
    "androidApp.page.testRing": "جرّب الرنة",
    "androidApp.page.trust": "التطبيق من Fermi نفسها. يفتح نفس حسابك اللي تستعمله بالكمبيوتر.",
    "androidApp.page.iphone": "آيفون: بعده ما متوفر. استعمل Fermi من Safari هسه.",
};

export function androidAppTranslations(locale: Locale): Record<string, string> {
    return locale === "ar" ? ar : en;
}
