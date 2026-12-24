// The English half of i18n-auto-send.ts, in its own file so that Arabic pages never download it.

export const en: Record<string, string> = {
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
