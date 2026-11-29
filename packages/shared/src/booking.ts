// =====================================================================
// Booking — free times from real hours and real bookings (T10)
// =====================================================================
// For stores whose product is a time slot (salons, barbers, clinics,
// studios). One pure module the storefront draws with and the server
// re-checks with, so a time the shopper sees as free is free by the same
// rule the booking is accepted by.
//
// A free time needs, for one staff member who does every chosen service:
//   - the store open that day, and the staff member working, for the whole
//     length of the chosen services (their minutes add up);
//   - no booking of theirs within the store's buffer before or after;
//   - not in the past, and at least the minimum notice ahead;
//   - within the days ahead the store takes bookings for.
// A store with no staff rows has one implicit staff: the shop itself.
//
// Times are Baghdad wall clock. Iraq has kept UTC+3 all year since 2008,
// so a fixed offset is exact and needs no time-zone database in the
// browser. Days are "YYYY-MM-DD" in Baghdad; times are minutes after
// Baghdad midnight.
// =====================================================================

export const BOOKING_WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type BookingWeekday = (typeof BOOKING_WEEKDAYS)[number];

/** Baghdad is UTC+3 all year (no daylight saving since 2008). */
export const BAGHDAD_OFFSET_MINUTES = 180;

export interface DayHours {
  /** "HH:MM", 24-hour. */
  open: string;
  close: string;
}

/** A week of hours; a missing or null day is closed. */
export type WeekHours = Partial<Record<BookingWeekday, DayHours | null>>;

/** commerce.booking in the store config. Hours are the merchant's own:
 *  without them the store takes no bookings and shows no times. */
export interface StoreBookingConfig {
  hours?: WeekHours;
  /** Minutes between the times offered: 15 or 30. */
  step_minutes?: number;
  /** Minutes kept free after each booking (cleaning, setting up). */
  buffer_minutes?: number;
  /** How many days ahead shoppers can book, today included. */
  horizon_days?: number;
  /** The soonest a booking may start, in minutes from now. */
  min_notice_minutes?: number;
  /** Up to how many minutes before the time a shopper may change or cancel. */
  cancel_notice_minutes?: number;
}

export const BOOKING_STEPS = [15, 30] as const;
export const BOOKING_DEFAULTS = {
  step_minutes: 30,
  buffer_minutes: 0,
  horizon_days: 14,
  min_notice_minutes: 60,
  cancel_notice_minutes: 180,
} as const;
export const BOOKING_LIMITS = {
  buffer_minutes: 120,
  horizon_days: 60,
  min_notice_minutes: 24 * 60,
  cancel_notice_minutes: 72 * 60,
} as const;

export interface BookingSettings {
  hours: Record<BookingWeekday, { open: number; close: number } | null>;
  step: number;
  buffer: number;
  horizonDays: number;
  minNotice: number;
  cancelNotice: number;
}

/** A staff member as availability needs them. */
export interface BookingStaff {
  id: string;
  name: string;
  /** Services they do; empty means every service. */
  service_ids: string[];
  /** Their own week; absent means the store's hours. Never longer than the store's. */
  hours?: WeekHours | null;
}

/** A booked time, as the storefront may know it: no names, no phones. */
export interface BusyInterval {
  /** null: booked before the store had staff, so it blocks everyone. */
  staff_id: string | null;
  /** Epoch milliseconds. */
  start: number;
  end: number;
}

export interface Slot {
  /** Minutes after Baghdad midnight. */
  start: number;
  free: boolean;
  /** Who would take it ("any": the first free); null for the shop itself. */
  staffId: string | null;
}

export type DayStatus = "closed" | "full" | "open";

export interface DaySummary {
  date: string;
  weekday: BookingWeekday;
  status: DayStatus;
  free: number;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Parsing                                                              */
/* ─────────────────────────────────────────────────────────────────── */

/** "HH:MM" → minutes, or null when it is not a time of day. */
export function clockToMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** minutes → "HH:MM" (24-hour), for storage and inputs. */
export function minutesToClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function parseDay(raw: DayHours | null | undefined): { open: number; close: number } | null {
  if (!raw) return null;
  const open = clockToMinutes(raw.open);
  const close = clockToMinutes(raw.close);
  return open !== null && close !== null && close > open ? { open, close } : null;
}

function parseWeek(raw: WeekHours | null | undefined): BookingSettings["hours"] {
  const out = {} as BookingSettings["hours"];
  for (const d of BOOKING_WEEKDAYS) out[d] = parseDay(raw?.[d]);
  return out;
}

function intIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

/** The store's booking rules, or null while it has no open day: then it
 *  offers no times at all, rather than times it never set. */
export function bookingSettings(cfg: StoreBookingConfig | null | undefined): BookingSettings | null {
  if (!cfg) return null;
  const hours = parseWeek(cfg.hours);
  if (!BOOKING_WEEKDAYS.some((d) => hours[d])) return null;
  const step = (BOOKING_STEPS as readonly number[]).includes(cfg.step_minutes ?? -1)
    ? (cfg.step_minutes as number)
    : BOOKING_DEFAULTS.step_minutes;
  return {
    hours,
    step,
    buffer: intIn(cfg.buffer_minutes, 0, BOOKING_LIMITS.buffer_minutes, BOOKING_DEFAULTS.buffer_minutes),
    horizonDays: intIn(cfg.horizon_days, 1, BOOKING_LIMITS.horizon_days, BOOKING_DEFAULTS.horizon_days),
    minNotice: intIn(cfg.min_notice_minutes, 0, BOOKING_LIMITS.min_notice_minutes, BOOKING_DEFAULTS.min_notice_minutes),
    cancelNotice: intIn(cfg.cancel_notice_minutes, 0, BOOKING_LIMITS.cancel_notice_minutes, BOOKING_DEFAULTS.cancel_notice_minutes),
  };
}

/* ─────────────────────────────────────────────────────────────────── */
/* Baghdad days                                                         */
/* ─────────────────────────────────────────────────────────────────── */

const DAY_MS = 86_400_000;

function dateParts(date: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Epoch ms of Baghdad midnight starting `date`. */
export function baghdadMidnight(date: string): number {
  const p = dateParts(date);
  if (!p) return Number.NaN;
  return Date.UTC(p[0], p[1] - 1, p[2]) - BAGHDAD_OFFSET_MINUTES * 60_000;
}

/** The Baghdad day an instant falls on. */
export function baghdadDate(ms: number): string {
  return new Date(ms + BAGHDAD_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/** Minutes after Baghdad midnight of an instant. */
export function baghdadMinutes(ms: number): number {
  const shifted = new Date(ms + BAGHDAD_OFFSET_MINUTES * 60_000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

export function weekdayOf(date: string): BookingWeekday {
  const p = dateParts(date);
  const day = p ? new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() : 0;
  return BOOKING_WEEKDAYS[day] ?? "sun";
}

/** `date` plus `days`, as a Baghdad day. */
export function addDays(date: string, days: number): string {
  return baghdadDate(baghdadMidnight(date) + days * DAY_MS + 12 * 3_600_000);
}

/** The instant a time on a Baghdad day starts. */
export function slotInstant(date: string, minutes: number): number {
  return baghdadMidnight(date) + minutes * 60_000;
}

/** The days shoppers can book now, today first. */
export function bookingDays(settings: BookingSettings, nowMs: number): string[] {
  const today = baghdadDate(nowMs);
  return Array.from({ length: settings.horizonDays }, (_, i) => addDays(today, i));
}

/* ─────────────────────────────────────────────────────────────────── */
/* Free times                                                           */
/* ─────────────────────────────────────────────────────────────────── */

/** The shop itself, when it has no staff rows. */
const SHOP: BookingStaff = { id: "", name: "", service_ids: [] };

export interface SlotQuery {
  settings: BookingSettings;
  /** Active staff; empty for a shop of one. */
  staff: BookingStaff[];
  /** The chosen services' ids, and their minutes added up. */
  serviceIds: string[];
  minutes: number;
  /** A staff id, or "any". */
  choice: string;
  busy: BusyInterval[];
  nowMs: number;
}

function doesAll(s: BookingStaff, serviceIds: string[]): boolean {
  return s.service_ids.length === 0 || serviceIds.every((id) => s.service_ids.includes(id));
}

/** Who can be booked for this choice, in the store's order. */
export function candidateStaff(staff: BookingStaff[], serviceIds: string[], choice: string): BookingStaff[] {
  if (staff.length === 0) return [SHOP];
  const able = staff.filter((s) => doesAll(s, serviceIds));
  return choice === "any" ? able : able.filter((s) => s.id === choice);
}

/** A staff member's working window on a day: their own hours inside the store's. */
function windowOf(s: BookingStaff, settings: BookingSettings, weekday: BookingWeekday): { open: number; close: number } | null {
  const store = settings.hours[weekday];
  if (!store) return null;
  if (!s.hours) return store;
  const own = parseDay(s.hours[weekday]);
  if (!own) return null;
  const open = Math.max(store.open, own.open);
  const close = Math.min(store.close, own.close);
  return close > open ? { open, close } : null;
}

function clashes(busy: BusyInterval[], staffId: string, start: number, end: number, bufferMs: number): boolean {
  return busy.some(
    (b) => (b.staff_id === null || staffId === "" || b.staff_id === staffId) && start < b.end + bufferMs && b.start < end + bufferMs,
  );
}

/**
 * Every time on the store's grid for one day that the chosen services fit
 * before closing, each marked free or booked. Times before the minimum
 * notice are left out (the past is not shown as "booked"). A closed day,
 * or no one able to do the chosen services, gives no times.
 */
export function slotsForDay(q: SlotQuery, date: string): Slot[] {
  const weekday = weekdayOf(date);
  const store = q.settings.hours[weekday];
  if (!store || q.minutes <= 0) return [];
  const people = candidateStaff(q.staff, q.serviceIds, q.choice);
  if (people.length === 0) return [];
  const windows = people.map((s) => ({ s, w: windowOf(s, q.settings, weekday) }));
  const earliest = q.nowMs + q.settings.minNotice * 60_000;
  const bufferMs = q.settings.buffer * 60_000;
  const out: Slot[] = [];
  for (let t = store.open; t + q.minutes <= store.close; t += q.settings.step) {
    const start = slotInstant(date, t);
    if (start < earliest) continue;
    const end = start + q.minutes * 60_000;
    const working = windows.filter(({ w }) => w !== null && t >= w.open && t + q.minutes <= w.close);
    if (working.length === 0) continue;
    const taker = working.find(({ s }) => !clashes(q.busy, s.id, start, end, bufferMs));
    out.push({ start: t, free: taker !== undefined, staffId: taker && taker.s.id !== "" ? taker.s.id : null });
  }
  return out;
}

/** Closed, full or how many free times, for each bookable day. */
export function daySummaries(q: SlotQuery): DaySummary[] {
  return bookingDays(q.settings, q.nowMs).map((date) => {
    const weekday = weekdayOf(date);
    if (!q.settings.hours[weekday]) return { date, weekday, status: "closed" as const, free: 0 };
    const free = slotsForDay(q, date).filter((s) => s.free).length;
    return { date, weekday, status: free > 0 ? ("open" as const) : ("full" as const), free };
  });
}

/** The soonest free time across the bookable days, or null. */
export function nextFreeSlot(q: SlotQuery): { date: string; slot: Slot } | null {
  for (const date of bookingDays(q.settings, q.nowMs)) {
    const slot = slotsForDay(q, date).find((s) => s.free);
    if (slot) return { date, slot };
  }
  return null;
}

/**
 * The server's check of one requested time: every staff member who could
 * take it right now, in the order to try them. Empty when the time is not
 * bookable (closed, outside the days ahead, too soon, off the grid, or
 * taken). The database re-checks the clash under a lock when it books.
 */
export function takersFor(q: SlotQuery, date: string, start: number): BookingStaff[] {
  if (!bookingDays(q.settings, q.nowMs).includes(date)) return [];
  const slot = slotsForDay(q, date).find((s) => s.start === start);
  if (!slot || !slot.free) return [];
  const weekday = weekdayOf(date);
  const begin = slotInstant(date, start);
  const end = begin + q.minutes * 60_000;
  const bufferMs = q.settings.buffer * 60_000;
  return candidateStaff(q.staff, q.serviceIds, q.choice).filter((s) => {
    const w = windowOf(s, q.settings, weekday);
    return w !== null && start >= w.open && start + q.minutes <= w.close && !clashes(q.busy, s.id, begin, end, bufferMs);
  });
}

/** The free times to offer when a requested one was just taken: the rest
 *  of that day, then the next days, at most `limit`. */
export function freeTimesFrom(q: SlotQuery, date: string, limit = 6): Array<{ date: string; start: number }> {
  const out: Array<{ date: string; start: number }> = [];
  for (const d of bookingDays(q.settings, q.nowMs)) {
    if (d < date) continue;
    for (const s of slotsForDay(q, d)) {
      if (s.free) out.push({ date: d, start: s.start });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Words                                                                */
/* ─────────────────────────────────────────────────────────────────── */

export type DayPart = "morning" | "afternoon" | "evening";

/** Before noon, noon to 5 PM, after 5 PM: how a time is grouped and read. */
export function dayPart(minutes: number): DayPart {
  return minutes < 12 * 60 ? "morning" : minutes < 17 * 60 ? "afternoon" : "evening";
}

/** "10:30", "1:00": 12-hour, Western digits; the day part says which half. */
export function clock12(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")}`;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Services                                                             */
/* ─────────────────────────────────────────────────────────────────── */

/** Longest service the storefront books, minutes (half a working day). */
export const SERVICE_MAX_MINUTES = 12 * 60;

/** A product the Booking template books: a service with booking on and
 *  its own length in minutes. */
export function isBookableService(p: {
  product_type?: string | null;
  booking_enabled?: boolean | null;
  duration_minutes?: number | null;
}): boolean {
  const m = p.duration_minutes;
  return (
    p.product_type === "service" &&
    p.booking_enabled === true &&
    typeof m === "number" &&
    Number.isInteger(m) &&
    m > 0 &&
    m <= SERVICE_MAX_MINUTES
  );
}

/** A booked line, as stored on bookings.items. */
export interface BookingItem {
  product_id: string;
  name: string;
  minutes: number;
  price: number;
}

/** The staff list as the storefront reads it (no one's phone, ever). */
export function parseStaffRow(row: { id: string; name: string; service_ids: string[] | null; hours: unknown }): BookingStaff {
  const hours = row.hours && typeof row.hours === "object" && !Array.isArray(row.hours) ? (row.hours as WeekHours) : null;
  return { id: row.id, name: row.name, service_ids: row.service_ids ?? [], ...(hours ? { hours } : {}) };
}

/* ─────────────────────────────────────────────────────────────────── */
/* A staff member's days                                                */
/* ─────────────────────────────────────────────────────────────────── */

/** A whole day: the store's own hours then cut it down (windowOf). */
const ALL_DAY: DayHours = { open: "00:00", close: "23:59" };

/** The days someone works, as booking_staff.hours: null (the store's
 *  hours) when they work every day, else their days off closed. */
export function staffHoursFromDays(days: readonly BookingWeekday[]): WeekHours | null {
  if (BOOKING_WEEKDAYS.every((d) => days.includes(d))) return null;
  const out: WeekHours = {};
  for (const d of BOOKING_WEEKDAYS) out[d] = days.includes(d) ? { ...ALL_DAY } : null;
  return out;
}

/** The days someone works, from booking_staff.hours (null: every day). */
export function staffWorkDays(hours: WeekHours | null | undefined): BookingWeekday[] {
  if (!hours) return [...BOOKING_WEEKDAYS];
  return BOOKING_WEEKDAYS.filter((d) => parseDay(hours[d]) !== null);
}
