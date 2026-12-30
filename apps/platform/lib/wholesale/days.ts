/** Baghdad days as the database writes them, "2026-12-30", on the wholesale pages. */

const DAY_MS = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** How many days `day` is before `today`; under zero when it is still to come. */
export function daysAgo(today: string, day: string): number {
    return Math.round((at(today) - at(day)) / DAY_MS);
}

/** The day `days` after this one. */
export function dayAfter(day: string, days: number): string {
    return new Date(at(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** "30/12" */
export function shortDay(day: string): string {
    const [, month, date] = day.split("-");
    return `${Number(date)}/${Number(month)}`;
}

/** "30/12/2026" */
export function fullDay(day: string): string {
    return `${shortDay(day)}/${day.slice(0, 4)}`;
}
