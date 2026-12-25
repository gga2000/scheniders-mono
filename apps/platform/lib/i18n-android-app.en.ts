// The English half of i18n-android-app.ts, in its own file so that Arabic pages never download it.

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
    "androidApp.play.trialOrdersLeft": "{count} orders left, from your store or typed in by you.",
    "androidApp.play.trialOrdersLeft.one": "1 order left, from your store or typed in by you.",
    "androidApp.play.trialPaused": "No new orders for now, from your store or typed in by you.",
    "androidApp.play.lockPaused": "Your store has stopped taking new orders.",
    "androidApp.play.previousStoreHelp": "Message us with the support button and we will bring your earlier store's data back.",
    "androidApp.play.planUnpaid": "The monthly payment did not go through.",
    "androidApp.play.walletEmptyBody": "WhatsApp messages are on hold because the wallet is empty. Orders carry on as normal.",
    "androidApp.play.suspendedBody": "Your account is on hold because the balance is not enough.",
    "androidApp.play.renewalShort": "Your plan renews on {date} for {price}. Your wallet is {short} short",
    "androidApp.play.customWaHint": "Fermi sends these to your customers on WhatsApp.",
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
