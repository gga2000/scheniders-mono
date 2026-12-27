import type { Scene } from "./looks";

/**
 * The times of the year a shop dresses up for (Ali's vote, 25 Dec 2026). Each
 * is offered from a while before until it is over; its photos stand in for the
 * main ones and go by themselves on `ends`. The moon's months come from the
 * calendar of Umm al-Qura that every browser and Node carry: Iraq's own
 * sighting can be a day off, so a feast's photos stay a day or two longer.
 */
export const SEASONS = ["eid", "ramadan", "newroz", "winter"] as const;
export type Season = (typeof SEASONS)[number];

/** How each season is shown in a photo. */
export const SEASON_LOOK = { eid: "eid", ramadan: "ramadan", newroz: "newroz", winter: "winter" } as const satisfies Record<Season, Scene>;

export interface SeasonNow {
    season: Season;
    /** Days until it begins; 0 once it did. */
    inDays: number;
    /** The first day without its photos, as YYYY-MM-DD in Baghdad. */
    ends: string;
}

const DAY_MS = 86_400_000;
const BAGHDAD_MS = 3 * 3_600_000;
const moon = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { timeZone: "UTC", month: "numeric", day: "numeric" });

type Day = [month: number, day: number];

interface Span {
    season: Season;
    calendar: "sun" | "moon";
    offered: Day;
    begins: Day;
    ends: Day;
}

/** Those that come first win where two meet: Eid is offered in the last days of Ramadan. */
const SPANS: readonly Span[] = [
    { season: "eid", calendar: "moon", offered: [9, 18], begins: [10, 1], ends: [10, 6] },
    { season: "eid", calendar: "moon", offered: [11, 26], begins: [12, 10], ends: [12, 16] },
    { season: "ramadan", calendar: "moon", offered: [8, 15], begins: [9, 1], ends: [10, 1] },
    { season: "newroz", calendar: "sun", offered: [3, 5], begins: [3, 21], ends: [3, 27] },
    { season: "winter", calendar: "sun", offered: [12, 1], begins: [12, 21], ends: [3, 1] },
];

/** Midnight UTC of the Baghdad day `now` is in: whole days are counted on it. */
const baghdadDay = (now: number): number => Math.floor((now + BAGHDAD_MS) / DAY_MS) * DAY_MS;

function dayOf(at: number, calendar: Span["calendar"]): Day {
    if (calendar === "sun") {
        const date = new Date(at);
        return [date.getUTCMonth() + 1, date.getUTCDate()];
    }
    const parts = moon.formatToParts(at);
    const part = (type: "month" | "day") => Number(parts.find((one) => one.type === type)?.value);
    return [part("month"), part("day")];
}

const before = ([month, day]: Day, [otherMonth, otherDay]: Day): boolean => month < otherMonth || (month === otherMonth && day < otherDay);
const within = (day: Day, from: Day, to: Day): boolean => (before(from, to) ? !before(day, from) && before(day, to) : !before(day, from) || before(day, to));

/** How many days from `from` until the calendar shows `day`. */
function daysUntil(from: number, calendar: Span["calendar"], [month, day]: Day): number {
    let days = 0;
    for (; days < 370; days += 1) {
        const [m, d] = dayOf(from + days * DAY_MS, calendar);
        if (m === month && d === day) return days;
    }
    throw new Error(`no day ${month}/${day} within a year`);
}

/** The season to offer photos for today. Null between seasons. */
export function seasonNow(now: number): SeasonNow | null {
    const today = baghdadDay(now);
    const span = SPANS.find(({ calendar, offered, ends }) => within(dayOf(today, calendar), offered, ends));
    if (!span) return null;
    const { season, calendar, offered, begins, ends } = span;
    return {
        season,
        inDays: within(dayOf(today, calendar), offered, begins) ? daysUntil(today, calendar, begins) : 0,
        ends: new Date(today + daysUntil(today, calendar, ends) * DAY_MS).toISOString().slice(0, 10),
    };
}

/** The day the photos of this season go. Null when it is not offered any more: a page can stay open until it is over. */
export function endOf(season: Season, now: number): string | null {
    const today = seasonNow(now);
    return today?.season === season ? today.ends : null;
}

/** The season a photo's look belongs to. */
export const seasonOf = (look: string): Season | null => SEASONS.find((season) => SEASON_LOOK[season] === look) ?? null;

/** A day as the shop reads it, in every language: 1/3 for the first of March. */
export function shownDay(day: string): string {
    const [, month, date] = day.split("-").map(Number);
    return `${date}/${month}`;
}
