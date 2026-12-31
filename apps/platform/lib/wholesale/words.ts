import { splitDozens } from "@scheniders/shared/wholesale";
import { WHOLESALE_WORDS } from "@scheniders/shared/wholesale-words";
import { daysAgo, shortDay, weekdayOf } from "./days";

export type T = (key: string, vars?: Record<string, string | number>) => string;

/** A count of pieces as the market says it: «درزنين و6 قطع». */
export function piecesText(t: T, pieces: number): string {
    const { dozens, pieces: rest } = splitDozens(pieces);
    const parts = [dozens ? t("wholesale.n.dozens", { count: dozens }) : "", rest ? t("wholesale.n.pieces", { count: rest }) : ""].filter(Boolean);
    return parts.length === 2 ? t("wholesale.n.both", { dozens: parts[0], pieces: parts[1] }) : parts[0] ?? t("wholesale.n.nothing");
}

/** A day to come, inside a sentence: «اليوم», «باجر», «الخميس», «الخميس 14/1» when it is more than a week away. */
export function dayAheadText(t: T, language: "ar" | "en", today: string, day: string): string {
    const days = daysAgo(day, today);
    if (days <= 0) return t("wholesale.day.today");
    if (days === 1) return t("wholesale.day.tomorrow");
    const name = t("wholesale.day.named", { day: WHOLESALE_WORDS[language].weekday(weekdayOf(day)) });
    return days <= 7 ? name : `${name} ${shortDay(day)}`;
}

/** «اليوم», «البارحة», «قبل 5 أيام». */
export function agoText(t: T, today: string, day: string): string {
    const days = daysAgo(today, day);
    if (days <= 0) return t("wholesale.ago.today");
    return days === 1 ? t("wholesale.ago.yesterday") : t("wholesale.ago.days", { count: days });
}

/** The same inside a sentence: «today», not «Today». */
export const agoInside = (t: T, today: string, day: string): string => agoText(t, today, day).toLowerCase();
