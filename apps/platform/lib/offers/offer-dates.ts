// =====================================================================
// Offer dates: when an offer starts and ends
// =====================================================================
// post_purchase_offers and product_order_bumps carry starts_at / ends_at
// (null = from now / no end). The store shows an offer only inside them
// (@scheniders/shared offerInDates; offer_in_dates for the confirm helper).
// The merchant picks days, in Baghdad time (UTC+3 all year, no summer
// time): «لحد 31/12» means through the end of 31 December in Baghdad.
// =====================================================================

const DAY_MS = 86_400_000;
const BAGHDAD_OFFSET_MS = 3 * 3_600_000;

export type StartChoice = "now" | "day";
export type EndChoice = "never" | "week" | "month_end" | "day";

/** A day as `YYYY-MM-DD` (the date input's value), in Baghdad. */
export function baghdadDay(ms: number): string {
    return new Date(ms + BAGHDAD_OFFSET_MS).toISOString().slice(0, 10);
}

/** The moment a Baghdad day starts, or null for a malformed day. */
export function baghdadDayStart(day: string): number | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
    if (!m) return null;
    const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - BAGHDAD_OFFSET_MS;
    return Number.isFinite(ms) && baghdadDay(ms) === day ? ms : null;
}

export interface DatesDraft {
    start: StartChoice;
    startDay: string;
    end: EndChoice;
    endDay: string;
}

/** The editor's choices for an offer's saved dates. */
export function datesDraftOf(row: { starts_at?: string | null; ends_at?: string | null } | null, now: number): DatesDraft {
    const today = baghdadDay(now);
    const startMs = row?.starts_at ? Date.parse(row.starts_at) : null;
    const endMs = row?.ends_at ? Date.parse(row.ends_at) : null;
    const future = startMs !== null && startMs > now;
    return {
        start: future ? "day" : "now",
        startDay: future && startMs !== null ? baghdadDay(startMs) : today,
        end: endMs === null ? "never" : "day",
        // ends_at is the start of the day after the last one.
        endDay: endMs !== null ? baghdadDay(endMs - 1) : baghdadDay(now + 7 * DAY_MS),
    };
}

export type DatesProblem = "start_day" | "end_day" | "end_before_start" | "ended";

/** What the editor saves, or why it cannot. `keepStart` keeps an offer's
 *  start that already passed, and `keepEnd` its saved end while its last day
 *  is still the one picked (an end set «بعد أسبوع» is an exact moment, not the
 *  end of a day): editing a running offer moves nothing it does not change.
 *  `allowEnded` lets an offer saved off keep an end that already passed (a
 *  merchant can still rename an ended offer or switch it off). */
export function datesToSave(
    d: DatesDraft,
    now: number,
    keepStart: string | null = null,
    keepEnd: string | null = null,
    allowEnded = false,
): { starts_at: string | null; ends_at: string | null } | { problem: DatesProblem } {
    let starts: number | null = null;
    if (d.start === "day") {
        starts = baghdadDayStart(d.startDay);
        if (starts === null) return { problem: "start_day" };
        if (starts <= now) starts = null;
    }
    const from = starts ?? now;
    let ends: number | null = null;
    if (d.end === "week") ends = from + 7 * DAY_MS;
    else if (d.end === "month_end") {
        const day = baghdadDay(from);
        const y = Number(day.slice(0, 4));
        const m = Number(day.slice(5, 7));
        ends = Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1) - BAGHDAD_OFFSET_MS;
    } else if (d.end === "day") {
        const dayStart = baghdadDayStart(d.endDay);
        if (dayStart === null) return { problem: "end_day" };
        const kept = keepEnd !== null ? Date.parse(keepEnd) : NaN;
        ends = Number.isFinite(kept) && baghdadDay(kept - 1) === d.endDay ? kept : dayStart + DAY_MS;
    }
    if (ends !== null && ends <= from && (starts !== null || !allowEnded)) return { problem: starts !== null ? "end_before_start" : "ended" };
    const keep = starts === null && keepStart !== null && Date.parse(keepStart) <= now ? keepStart : null;
    // An ended offer saved off keeps its past start: its end must still come after it.
    if (keep !== null && ends !== null && ends <= Date.parse(keep)) return { problem: "end_before_start" };
    return {
        starts_at: starts !== null ? new Date(starts).toISOString() : keep,
        ends_at: ends !== null ? new Date(ends).toISOString() : null,
    };
}

export type Schedule =
    | { state: "always" }
    | { state: "soon"; startsDay: string }
    | { state: "live"; daysLeft: number; endsDay: string }
    | { state: "ended" };

/** Where an offer stands today, for its card. */
export function scheduleOf(row: { starts_at?: string | null; ends_at?: string | null }, now: number): Schedule {
    const startMs = row.starts_at ? Date.parse(row.starts_at) : null;
    const endMs = row.ends_at ? Date.parse(row.ends_at) : null;
    if (endMs !== null && endMs <= now) return { state: "ended" };
    if (startMs !== null && startMs > now) return { state: "soon", startsDay: baghdadDay(startMs) };
    if (endMs === null) return { state: "always" };
    return { state: "live", daysLeft: Math.max(1, Math.ceil((endMs - now) / DAY_MS)), endsDay: baghdadDay(endMs - 1) };
}

/** `YYYY-MM-DD` as the app writes dates (18/11). */
export function shortDay(day: string): string {
    return `${Number(day.slice(8, 10))}/${Number(day.slice(5, 7))}`;
}
