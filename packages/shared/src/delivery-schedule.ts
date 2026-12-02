// =====================================================================
// Delivery schedule — the days and times a local food seller delivers
// =====================================================================
// A sweets shop, bakery or home kitchen delivers inside its own city at
// times it chooses: «اليوم 5 إلى 8 المسا», «باچر 10 إلى 1». The merchant sets
// the windows (which weekdays, from and to), an optional same-day cut-off
// («طلبات اليوم لحد الساعة 2») and the dates it is closed. This turns that
// setting and a moment into the choices a shopper can make, in Baghdad
// time, and answers whether one choice is still open.
//
// Pure. The storefront resolves it after mount (pages are cached, so a
// server-drawn "today" can be a day stale) and the checkout server runs
// the same function again when the order arrives, so a choice that closed
// while the shopper was filling the form is refused, never saved.
// =====================================================================

import { CONTACT_WEEKDAYS } from "./contact-line";
import type { ContactWeekday, DeliveryWindow } from "./types/store-config-v2";

/** Local sellers in this market deliver in Baghdad time. */
export const DELIVERY_TIMEZONE = "Asia/Baghdad";

const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_WINDOWS = 8;
const MAX_DAYS_AHEAD = 14;
const DEFAULT_DAYS_AHEAD = 3;

/** A schedule that passed validation: only well-formed windows remain. */
export interface DeliverySchedule {
  windows: DeliveryWindow[];
  cutoff: string | null;
  closed: Set<string>;
  daysAhead: number;
}

/** One choice the shopper can make: a date and a window on it. */
export interface DeliveryOption {
  /** Baghdad calendar date, "YYYY-MM-DD". */
  date: string;
  window_id: string;
  from: string;
  to: string;
  /** 0 = today, 1 = tomorrow… (Baghdad days). */
  offset: number;
  weekday: ContactWeekday;
}

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isClock(v: unknown): v is string {
  return typeof v === "string" && CLOCK_RE.test(v);
}

function isWeekday(v: unknown): v is ContactWeekday {
  return CONTACT_WEEKDAYS.some((w) => w === v);
}

function parseWindow(raw: unknown): DeliveryWindow | null {
  if (!isRecord(raw)) return null;
  const { id, days, from, to } = raw;
  if (typeof id !== "string" || id.trim().length === 0 || id.length > 40) return null;
  if (!Array.isArray(days) || days.length === 0 || !days.every(isWeekday)) return null;
  if (!isClock(from) || !isClock(to) || minutes(from) >= minutes(to)) return null;
  return { id, days: [...new Set(days)], from, to };
}

/**
 * The merchant's setting, checked. Null when it is off or has no usable
 * window: then nothing about delivery days is shown or required anywhere.
 * A malformed window is dropped, never guessed at.
 */
export function parseDeliverySchedule(raw: unknown): DeliverySchedule | null {
  if (!isRecord(raw) || raw.enabled !== true) return null;
  const seen = new Set<string>();
  const windows: DeliveryWindow[] = [];
  for (const w of Array.isArray(raw.windows) ? raw.windows.slice(0, MAX_WINDOWS) : []) {
    const parsed = parseWindow(w);
    if (!parsed || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    windows.push(parsed);
  }
  if (windows.length === 0) return null;
  windows.sort((a, b) => minutes(a.from) - minutes(b.from));
  const cutoff = isClock(raw.same_day_cutoff) ? raw.same_day_cutoff : null;
  const closed = new Set(
    (Array.isArray(raw.closed_dates) ? raw.closed_dates : []).filter(
      (d): d is string => typeof d === "string" && DATE_RE.test(d),
    ),
  );
  const ahead = typeof raw.days_ahead === "number" && Number.isInteger(raw.days_ahead) ? raw.days_ahead : DEFAULT_DAYS_AHEAD;
  return { windows, cutoff, closed, daysAhead: Math.min(MAX_DAYS_AHEAD, Math.max(1, ahead)) };
}

/** The Baghdad wall clock of an instant: its date, weekday and minute of day. */
function baghdadNow(now: Date): { date: string; dayNumber: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DELIVERY_TIMEZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  return {
    date,
    dayNumber: Date.UTC(Number(get("year")), Number(get("month")) - 1, Number(get("day"))) / 86_400_000,
    minute: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

function dayAt(dayNumber: number): { date: string; weekday: ContactWeekday } {
  const d = new Date(dayNumber * 86_400_000);
  const weekday = CONTACT_WEEKDAYS[d.getUTCDay()] ?? "sun";
  return { date: d.toISOString().slice(0, 10), weekday };
}

/**
 * Every choice open at `now`, soonest first. Today is offered only before
 * the cut-off, and a window today only before it starts; a closed date or
 * a weekday a window does not run on offers nothing.
 */
export function deliveryOptions(schedule: DeliverySchedule, now: Date): DeliveryOption[] {
  const clock = baghdadNow(now);
  const out: DeliveryOption[] = [];
  for (let offset = 0; offset < schedule.daysAhead; offset++) {
    const { date, weekday } = dayAt(clock.dayNumber + offset);
    if (schedule.closed.has(date)) continue;
    if (offset === 0 && schedule.cutoff && clock.minute >= minutes(schedule.cutoff)) continue;
    for (const w of schedule.windows) {
      if (!w.days.includes(weekday)) continue;
      if (offset === 0 && clock.minute >= minutes(w.from)) continue;
      out.push({ date, window_id: w.id, from: w.from, to: w.to, offset, weekday });
    }
  }
  return out;
}

/** The open choice matching `date` and `window_id`, or null when it has closed. */
export function findDeliveryOption(
  schedule: DeliverySchedule,
  choice: { date: string; window_id: string },
  now: Date,
): DeliveryOption | null {
  return deliveryOptions(schedule, now).find((o) => o.date === choice.date && o.window_id === choice.window_id) ?? null;
}

/** True while some window today can still be chosen. */
export function takingOrdersToday(schedule: DeliverySchedule, now: Date): boolean {
  return deliveryOptions(schedule, now).some((o) => o.offset === 0);
}
