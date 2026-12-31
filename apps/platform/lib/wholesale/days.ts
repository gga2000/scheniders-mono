import { shortDay } from "@scheniders/shared/wholesale";

/** Baghdad days as the database writes them, "2026-12-30", on the wholesale pages. The shop's own page shares the first two. */
export { daysAgo, shortDay } from "@scheniders/shared/wholesale";

const DAY_MS = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The day `days` after this one. */
export function dayAfter(day: string, days: number): string {
    return new Date(at(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** "30/12/2026" */
export function fullDay(day: string): string {
    return `${shortDay(day)}/${day.slice(0, 4)}`;
}
