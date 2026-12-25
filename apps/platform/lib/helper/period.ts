import { baghdadDayStart } from "@/lib/mcp/format";

/** Days as YYYY-MM-DD, counted on a calendar without a clock (Iraq has no summer time). */
const DAY_MS = 24 * 60 * 60 * 1000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, days: number) => new Date(at(day) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY_MS) + 1;

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const monthEnd = (day: string) => addDays(monthStart(addDays(`${day.slice(0, 7)}-28`, 4)), -1);

export type Period = { from: string; to: string };

/**
 * The days to hold a period against: a period from the 1st against the same
 * days of the month before (a whole month against the whole month), any other
 * against the same number of days right before it.
 */
export function periodBefore({ from, to }: Period): Period {
    if (from === monthStart(from) && to.slice(0, 7) === from.slice(0, 7)) {
        const lastOfPrevious = addDays(from, -1);
        const first = monthStart(lastOfPrevious);
        const sameDay = addDays(first, daysBetween(from, to) - 1);
        return { from: first, to: to === monthEnd(to) || sameDay > lastOfPrevious ? lastOfPrevious : sameDay };
    }
    const days = daysBetween(from, to);
    return { from: addDays(from, -days), to: addDays(from, -1) };
}

/**
 * A period's start and end instants. When the shop's period ends today, the
 * one before it stops at the same hour, so half a day is never held against a
 * whole one.
 */
export function periodInstants(period: Period, today: string, cutAt: Period, now: number = Date.now()): { start: string; end: string } {
    const dayEnd = Date.parse(baghdadDayStart(period.to)) + DAY_MS;
    const left = cutAt.to === today ? Date.parse(baghdadDayStart(today)) + DAY_MS - now : 0;
    return { start: baghdadDayStart(period.from), end: new Date(dayEnd - left).toISOString() };
}
