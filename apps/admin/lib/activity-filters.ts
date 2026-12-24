import { z } from "zod";
import { isActivityKind, type ActivityKind } from "@/lib/activity-kinds";
import { addDays, dayOf } from "@/lib/baghdad-day";
import { formatDay } from "@/lib/format";

/**
 * The Activity page's filters as its address keeps them, so a filtered view
 * can be sent to a colleague: ?person=…&shop=…&kind=money&from=…&to=…&page=2.
 * Days are written as days, never as "today": a link sent this evening shows
 * the same steps tomorrow. All days are on the Baghdad calendar.
 */
export interface ActivityFilters {
  /** A staff member's id. */
  person: string | null;
  /** A shop's id. */
  shop: string | null;
  kind: ActivityKind | null;
  /** First and last day, both included: "2026-12-24". */
  from: string | null;
  to: string | null;
  page: number;
}

const idSchema = z.uuid();
/** The staff log starts in 2026: an older year is one still being typed. */
export const FIRST_LOG_DAY = "2026-01-01";

function readId(value: string | null): string | null {
  return idSchema.safeParse(value).data ?? null;
}

/** A real day the log can hold, or null: "2026-02-30" is no day. */
export function readLogDay(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < FIRST_LOG_DAY) return null;
  const noon = Date.parse(`${value}T12:00:00+03:00`);
  return !Number.isNaN(noon) && dayOf(noon) === value ? value : null;
}

/** The filters in an address. A part that cannot be read is left out, not guessed. */
export function readActivityFilters(address: { get(name: string): string | null }): ActivityFilters {
  const kind = address.get("kind");
  const from = readLogDay(address.get("from"));
  const to = readLogDay(address.get("to"));
  const page = Number(address.get("page"));
  // Days written the wrong way round still name the days between them.
  const swapped = from !== null && to !== null && from > to;
  return {
    person: readId(address.get("person")),
    shop: readId(address.get("shop")),
    kind: kind !== null && isActivityKind(kind) ? kind : null,
    from: swapped ? to : from,
    to: swapped ? from : to,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** The address of a filtered view: "?person=…&page=2", or "?" with nothing on. */
export function activityAddress(filters: ActivityFilters): string {
  const params = new URLSearchParams();
  for (const key of ["person", "shop", "kind", "from", "to"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (filters.page > 1) params.set("page", String(filters.page));
  return `?${params.toString()}`;
}

/** What the page asks GET /api/activity for. */
export function activityRequest(filters: ActivityFilters, limit: number): string {
  const params = new URLSearchParams({ page: String(filters.page), limit: String(limit) });
  if (filters.person) params.set("staff_id", filters.person);
  if (filters.shop) params.set("tenant_id", filters.shop);
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.from) params.set("date_from", filters.from);
  if (filters.to) params.set("date_to", filters.to);
  return `/api/activity?${params.toString()}`;
}

export function hasActivityFilter({ person, shop, kind, from, to }: ActivityFilters): boolean {
  return [person, shop, kind, from, to].some((value) => value !== null);
}

export const DAY_PRESETS = ["all", "today", "yesterday", "week"] as const;
export type DayPreset = (typeof DAY_PRESETS)[number];
export type DayRange = Pick<ActivityFilters, "from" | "to">;

/**
 * The days a button picks. The week is the staff week, Saturday to Friday,
 * and runs to its Friday, so on a Saturday it is not the same as "Today".
 */
export function presetRange(preset: DayPreset, today: string): DayRange {
  switch (preset) {
    case "all":
      return { from: null, to: null };
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const day = addDays(today, -1);
      return { from: day, to: day };
    }
    case "week": {
      const sinceSaturday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 1) % 7;
      const saturday = addDays(today, -sinceSaturday);
      return { from: saturday, to: addDays(saturday, 6) };
    }
  }
}

/** The button a range belongs to today, or "picked" for days chosen by hand. */
export function presetOf(range: DayRange, today: string): DayPreset | "picked" {
  return (
    DAY_PRESETS.find((preset) => {
      const days = presetRange(preset, today);
      return days.from === range.from && days.to === range.to;
    }) ?? "picked"
  );
}

const dayName = (day: string, now: Date) => formatDay(`${day}T12:00:00+03:00`, now);

/** The days in words: "Today", "Fri 18 Dec", "Sat 19 Dec to Mon 21 Dec", "Since Sat 19 Dec". Null for every day. */
export function rangeWords(range: DayRange, now: Date): string | null {
  const { from, to } = range;
  if (!from && !to) return null;
  const preset = presetOf(range, dayOf(now));
  if (preset === "today") return "Today";
  if (preset === "yesterday") return "Yesterday";
  if (preset === "week") return "This week";
  if (from && to) return from === to ? dayName(from, now) : `${dayName(from, now)} to ${dayName(to, now)}`;
  return from ? `Since ${dayName(from, now)}` : `Until ${dayName(to ?? "", now)}`;
}
