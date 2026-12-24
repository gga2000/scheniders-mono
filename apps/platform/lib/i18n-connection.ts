// Weak internet: the connection note, the screen shown when the server could
// not be asked who the user is, and what a save says when it got no answer.
// Merged into lib/i18n-en.ts and lib/i18n-ar.ts like the other split dictionaries.

export const en: Record<string, string> = {
    "connection.offline": "No internet. You see the last saved data",
    "connection.unreachable": "Weak connection. Trying again",
    "connection.slow": "Still saving, the internet is slow",
    "connection.waiting.one": "1 change waits for the internet. Keep the page open",
    "connection.waiting": "{count} changes wait for the internet. Keep the page open",
    "connection.back": "Back online",
    "connection.backSaved": "Back online, everything is saved",
    "connection.noAnswer": "The server did not answer. Check the internet and try again.",
    "connection.screen.title": "We can't reach Fermi",
    "connection.screen.body": "The internet is weak or cut. Your account and orders are safe. We keep trying and open the app as soon as it works.",
    "connection.screen.retry": "Try now",
    "connection.screen.trying": "Trying…",
};

export const ar: Record<string, string> = {
    "connection.offline": "ماكو إنترنت. دا تشوف آخر بيانات محفوظة",
    "connection.unreachable": "النت ضعيف. دا نجرّب مرة ثانية",
    "connection.slow": "بعدنا دا نحفظ، النت بطيء",
    "connection.waiting.one": "تعديل واحد ينتظر النت. لا تسدّ الصفحة",
    "connection.waiting.two": "تعديلين ينتظرون النت. لا تسدّ الصفحة",
    "connection.waiting.few": "{count} تعديلات تنتظر النت. لا تسدّ الصفحة",
    "connection.waiting": "{count} تعديل ينتظر النت. لا تسدّ الصفحة",
    "connection.back": "رجع النت",
    "connection.backSaved": "رجع النت، وكلشي انحفظ",
    "connection.noAnswer": "ما وصلنا جواب من السيرفر. تأكد من النت وجرّب مرة ثانية.",
    "connection.screen.title": "ما نكدر نوصل لفيرمي",
    "connection.screen.body": "النت ضعيف أو مقطوع. حسابك وطلباتك محفوظة. دا نجرّب، وأول ما يرجع النت ينفتح التطبيق وحده.",
    "connection.screen.retry": "جرّب هسه",
    "connection.screen.trying": "دا نجرّب…",
};
