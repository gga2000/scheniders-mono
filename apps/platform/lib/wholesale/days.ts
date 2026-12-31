import { shortDay } from "@scheniders/shared/wholesale";

/** Baghdad days as the database writes them, "2026-12-30", on the wholesale pages. The shop's own page shares them. */
export { dayAfter, daysAgo, shortDay, weekdayOf } from "@scheniders/shared/wholesale";

/** "30/12/2026" */
export function fullDay(day: string): string {
    return `${shortDay(day)}/${day.slice(0, 4)}`;
}
