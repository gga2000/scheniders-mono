// The English half of i18n-connection.ts, in its own file so that Arabic pages never download it.

export const en: Record<string, string> = {
    "connection.offline": "No internet. You see the last saved data",
    "connection.unreachable": "Weak connection. Trying again",
    "connection.slow": "Still saving, the internet is slow",
    "connection.waiting.one": "1 change waits for the internet. Keep the page open",
    "connection.waiting": "{count} changes wait for the internet. Keep the page open",
    "connection.back": "Back online",
    "connection.backSaved": "Back online, everything is saved",
    "connection.left.sent.one": "1 change from last time is saved now",
    "connection.left.sent": "{count} changes from last time are saved now",
    "connection.left.failed.order": "Order {label}: your last change was not saved",
    "connection.left.failed.create": "The order for {label} was not made",
    "connection.left.failed.note": "Your note was not saved: {label}",
    "connection.left.changed": "Someone changed the order after you. Open it and check.",
    "connection.left.old": "It waited more than 3 days for the internet. Check and do it again.",
    "connection.noAnswer": "The server did not answer. Check the internet and try again.",
    "connection.screen.title": "We can't reach Fermi",
    "connection.screen.body": "The internet is weak or cut. Your account and orders are safe. We keep trying and open the app as soon as it works.",
    "connection.screen.retry": "Try now",
    "connection.screen.trying": "Trying…",
};
