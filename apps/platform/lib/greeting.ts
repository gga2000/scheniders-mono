import { baghdadHour } from "@/lib/analytics/dashboard-calculations";

/** The greeting's key for an hour of the day (0-23), in lib/i18n-*. */
export function greetingKey(hour: number): string {
    if (hour < 12) return "dashboard.greeting.morning";
    if (hour < 18) return "dashboard.greeting.afternoon";
    return "dashboard.greeting.evening";
}

/** The line over the shop's name on a phone's Home. It names the person, unless the shop carries their name. */
export function greetingLine(t: (key: string, vars?: Record<string, string>) => string, now: Date, person: string | null | undefined, shop: string | null): string {
    const greeting = t(greetingKey(baghdadHour(now)));
    return person && person !== shop ? t("dashboard.greeting.withName", { greeting, name: person }) : greeting;
}
