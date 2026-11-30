type Translate = (key: string, vars?: Record<string, string | number>) => string;

const HOURS_PER_DAY = 24;

/** At most one decimal, and none when it is zero: «2.8», «3», never «3.0». */
export function oneDecimal(value: number): string {
    return value.toFixed(1).replace(/\.0$/, "");
}

/**
 * A wait as the reports page says it: in days from a day up («2.8 يوم»), in
 * hours under a day («5 ساعة»), and never «0 ساعة» or «0.0 يوم» for an order
 * delivered the day it arrived.
 */
export function durationText(hours: number, t: Translate): string {
    return hours >= HOURS_PER_DAY
        ? t("reports.unit.days", { n: oneDecimal(hours / HOURS_PER_DAY) })
        : t("reports.unit.hours", { n: Math.max(1, Math.round(hours)) });
}
