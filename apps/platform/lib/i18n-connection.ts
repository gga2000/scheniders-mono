// Weak internet: the connection note, the screen shown when the server could
// not be asked who the user is, and what a save says when it got no answer.
// Merged into lib/i18n-en.ts and lib/i18n-ar.ts like the other split dictionaries.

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
