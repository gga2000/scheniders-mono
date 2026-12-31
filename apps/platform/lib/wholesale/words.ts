import { splitDozens } from "@scheniders/shared/wholesale";
import { daysAgo } from "./days";

export type T = (key: string, vars?: Record<string, string | number>) => string;

/** A count of pieces as the market says it: «درزنين و6 قطع». */
export function piecesText(t: T, pieces: number): string {
    const { dozens, pieces: rest } = splitDozens(pieces);
    const parts = [dozens ? t("wholesale.n.dozens", { count: dozens }) : "", rest ? t("wholesale.n.pieces", { count: rest }) : ""].filter(Boolean);
    return parts.length === 2 ? t("wholesale.n.both", { dozens: parts[0], pieces: parts[1] }) : parts[0] ?? t("wholesale.n.nothing");
}

/** «اليوم», «البارحة», «قبل 5 أيام». */
export function agoText(t: T, today: string, day: string): string {
    const days = daysAgo(today, day);
    if (days <= 0) return t("wholesale.ago.today");
    return days === 1 ? t("wholesale.ago.yesterday") : t("wholesale.ago.days", { count: days });
}

/** The same inside a sentence: «today», not «Today». */
export const agoInside = (t: T, today: string, day: string): string => agoText(t, today, day).toLowerCase();
