// The Bookings page's sums (T10): the week strip, each day's rows, the free
// times the add and move windows offer, and who takes a time the merchant
// typed. Pure, so it is tested without the database.

import {
    addDays,
    baghdadDate,
    baghdadMinutes,
    candidateStaff,
    slotsForDay,
    type BookingItem,
    type BookingSettings,
    type BookingStaff,
    type BusyInterval,
} from "@scheniders/shared";

/** The fields of a booking these sums read. */
export interface BookingTimes {
    id: string;
    staff_id: string | null;
    starts_at: string;
    ends_at: string;
    status: string;
}

/** `count` days from `from`, "YYYY-MM-DD". */
export function stripDays(from: string, count: number): string[] {
    return Array.from({ length: count }, (_, i) => addDays(from, i));
}

/** The Baghdad day a booking starts on. */
export function bookingDay(row: Pick<BookingTimes, "starts_at">): string {
    return baghdadDate(Date.parse(row.starts_at));
}

/** Minutes after Baghdad midnight the booking starts. */
export function bookingStart(row: Pick<BookingTimes, "starts_at">): number {
    return baghdadMinutes(Date.parse(row.starts_at));
}

/** How long the booking is, minutes. */
export function bookingLength(row: Pick<BookingTimes, "starts_at" | "ends_at">): number {
    return Math.round((Date.parse(row.ends_at) - Date.parse(row.starts_at)) / 60_000);
}

/** One day's bookings, earliest first. */
export function rowsOn<T extends BookingTimes>(rows: readonly T[], date: string): T[] {
    return rows.filter((r) => bookingDay(r) === date).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
}

/** How many are still booked on each day. */
export function bookedCounts(rows: readonly BookingTimes[]): Map<string, number> {
    const out = new Map<string, number>();
    for (const r of rows) if (r.status === "booked") out.set(bookingDay(r), (out.get(bookingDay(r)) ?? 0) + 1);
    return out;
}

/** The booked rows as availability reads them, leaving out the one being moved. */
export function busyFrom(rows: readonly BookingTimes[], skipId: string | null = null): BusyInterval[] {
    return rows
        .filter((r) => r.status === "booked" && r.id !== skipId)
        .map((r) => ({ staff_id: r.staff_id, start: Date.parse(r.starts_at), end: Date.parse(r.ends_at) }));
}

export interface FreeTimesInput {
    settings: BookingSettings;
    staff: BookingStaff[];
    serviceIds: string[];
    minutes: number;
    /** A staff id, or "any". */
    choice: string;
    busy: BusyInterval[];
    date: string;
    nowMs: number;
}

/**
 * The free times on the store's grid for one day, as the storefront would
 * offer them, but with no minimum notice: the merchant may fit someone in
 * right now. Past times are left out.
 */
export function freeStarts(input: FreeTimesInput): Array<{ start: number; staffId: string | null }> {
    const settings = { ...input.settings, minNotice: 0 };
    return slotsForDay({ ...input, settings }, input.date)
        .filter((s) => s.free)
        .map((s) => ({ start: s.start, staffId: s.staffId }));
}

/**
 * Who takes a time the merchant chose: the person picked, or with "any" the
 * first able person free then (else the first able person, and the
 * database's guard answers). null for a shop with no staff.
 */
export function takerFor(
    staff: BookingStaff[],
    serviceIds: string[],
    choice: string,
    busy: BusyInterval[],
    startMs: number,
    minutes: number,
): string | null {
    const able = candidateStaff(staff, serviceIds, choice);
    const endMs = startMs + minutes * 60_000;
    const free = able.find((s) => !busy.some((b) => (b.staff_id === null || b.staff_id === s.id) && startMs < b.end && b.start < endMs));
    const id = (free ?? able[0])?.id ?? "";
    return id === "" ? null : id;
}

/** The chosen services as a booking stores them, in the store's order. */
export function itemsFor(
    services: ReadonlyArray<{ id: string; name: string; minutes: number; price: number }>,
    ids: readonly string[],
): BookingItem[] {
    return services
        .filter((s) => ids.includes(s.id))
        .map((s) => ({ product_id: s.id, name: s.name, minutes: s.minutes, price: s.price }));
}
