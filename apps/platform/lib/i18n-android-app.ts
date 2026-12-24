// The Fermi Android app (Ali, 4 Dec 2026): the install page (/android), the
// Settings card with its QR, and the per-phone ringing switch. Merged into
// lib/i18n.ts like the other split dictionaries.

export const en: Record<string, string> = {
    // Settings, on a computer or a browser: get the app.
    "androidApp.card.title": "Fermi app for Android",
    "androidApp.card.body": "Every new order rings on your phone with its own sound, and its card follows the order to delivery.",
    "androidApp.card.scan": "Scan with your phone's camera",
    "androidApp.card.qrLabel": "Code that opens the Fermi app download",
    "androidApp.card.openLink": "Open the download page",

    // Settings, inside the app: this phone's switch.
    // Asked before a phone the app did not vouch for starts to ring.
    "androidApp.link.title": "Ring this phone for new orders?",
    "androidApp.link.body": "It will show every new order with the customer's details. Say yes only if you just opened the Fermi app on your own phone. If you came here from a link someone sent you, press No.",
    "androidApp.link.yes": "Yes, it's my phone",
    "androidApp.link.no": "No",
    "androidApp.link.failed": "We couldn't link the phone. Try again.",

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

    // Google Play's copy of the app (1.6): the same lines with nothing that
    // asks for payment or says where to pay (hooks/use-play-app.ts).
    "androidApp.play.lockOrdersLeft": "Your store still takes orders ({count} left).",
    "androidApp.play.lockOrdersLeft.one": "Your store still takes orders (1 left).",
    "androidApp.play.lockPaused": "Your store has stopped taking new orders.",
    "androidApp.play.previousStoreHelp": "Message us with the support button and we will bring your earlier store's data back.",
    "androidApp.play.planUnpaid": "The monthly payment did not go through.",
    "androidApp.play.walletEmptyBody": "WhatsApp messages are on hold because the wallet is empty. Orders carry on as normal.",
    "androidApp.play.suspendedBody": "Your account is on hold because the balance is not enough.",
    "androidApp.play.renewalShort": "Your plan renews on {date} for {price}. Your wallet is {short} short",
    "androidApp.play.customWaHint": "Fermi sends these to your customers on WhatsApp for free.",
    "androidApp.play.teamFull": "Your team is full on this plan. Remove a member or cancel a pending invite.",
    "androidApp.play.branchLimit": "Your plan has no room for another POS branch.",
    "androidApp.play.branchLimitStarter": "The Start plan has no POS.",
    "androidApp.play.open": "Open",

    // The line at the top of the app on a phone (app-phone-line.tsx).
    "androidApp.line.updateTitle": "A newer Fermi app is ready",
    "androidApp.line.updateBody": "Update it to get every alert.",
    "androidApp.line.updateButton": "Update",
    "androidApp.line.mutedTitle": "This phone doesn't ring for orders",
    "androidApp.line.mutedBody": "Open your phone's Settings, then Apps, Fermi, Notifications, and switch them on.",
    "androidApp.line.later": "Not now",
};

export const ar: Record<string, string> = {
    "androidApp.card.title": "تطبيق Fermi للأندرويد",
    "androidApp.card.body": "كل طلب جديد يرن على موبايلك بصوته الخاص، وبطاقته تتبع الطلب لحد ما يوصل.",
    "androidApp.card.scan": "صوّر الرمز بكاميرا موبايلك",
    "androidApp.card.qrLabel": "رمز يفتح تنزيل تطبيق Fermi",
    "androidApp.card.openLink": "افتح صفحة التنزيل",

    "androidApp.link.title": "تريد هذا الموبايل يرن للطلبات الجديدة؟",
    "androidApp.link.body": "راح تطلع بيه كل الطلبات الجديدة ومعلومات الزبائن. وافق بس إذا هسه فتحت تطبيق Fermi من موبايلك. إذا وصلت هنا من رابط دزّه إلك أحد، اضغط لا.",
    "androidApp.link.yes": "إي، هذا موبايلي",
    "androidApp.link.no": "لا",
    "androidApp.link.failed": "ما كدرنا نربط الموبايل. جرّب مرة ثانية.",

    "androidApp.ring.title": "رنّ الطلبات الجديدة على هذا الموبايل",
    "androidApp.ring.desc": "الكل بالفريق يرنلهم. هذا يطفيه عندك بس.",
    "androidApp.ring.failed": "ما كدرنا نحفظ. جرّب مرة ثانية.",
    "androidApp.ring.test": "جرّب الرنة",
    "androidApp.ring.testSent": "اندزت. موبايلك يرن خلال ثواني.",
    "androidApp.ring.testNotReady": "هذا الموبايل بعده ما يكدر يرن. سدّ Fermi وافتحه مرة ثانية.",
    "androidApp.ring.testFailed": "ما كدرنا ندز التجربة. جرّب مرة ثانية.",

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

    "androidApp.play.lockOrdersLeft": "متجرك بعده يستقبل طلبات (باقي {count} طلب).",
    "androidApp.play.lockOrdersLeft.one": "متجرك بعده يستقبل طلبات (باقي طلب واحد).",
    "androidApp.play.lockPaused": "متجرك وكف وما يستقبل طلبات جديدة.",
    "androidApp.play.previousStoreHelp": "راسلنا من زر الدعم ونرجعلك بيانات متجرك السابق.",
    "androidApp.play.planUnpaid": "الاشتراك الشهري ما اندفع.",
    "androidApp.play.walletEmptyBody": "رسائل واتساب واكفة لأن رصيد المحفظة خلص. الطلبات تستمر كالمعتاد.",
    "androidApp.play.suspendedBody": "حسابك وكف لأن الرصيد ما يكفي.",
    "androidApp.play.renewalShort": "باقتك تتجدد {date} وسعرها {price}. محفظتك ناقصها {short}",
    "androidApp.play.customWaHint": "فيرمي يدز هالرسائل لزباينك على واتساب مجاناً.",
    "androidApp.play.teamFull": "فريقك مليان بهاي الباقة. احذف عضو أو ألغي دعوة معلّقة.",
    "androidApp.play.branchLimit": "ما بقى مكان لفرع كاشير بباقتك.",
    "androidApp.play.branchLimitStarter": "باقة البداية ما بيها كاشير.",
    "androidApp.play.open": "افتح",

    "androidApp.line.updateTitle": "أكو نسخة أجدد من تطبيق Fermi",
    "androidApp.line.updateBody": "حدّثه حتى توصلك كل التنبيهات.",
    "androidApp.line.updateButton": "حدّث",
    "androidApp.line.mutedTitle": "هذا الموبايل ما يرن للطلبات",
    "androidApp.line.mutedBody": "افتح إعدادات الموبايل، بعدين التطبيقات، Fermi، الإشعارات، وشغّلها.",
    "androidApp.line.later": "مو هسه",
};
