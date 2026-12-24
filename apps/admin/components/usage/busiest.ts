import { formatCount } from "@/lib/format";

/** Fewer orders than this and one good evening decides the "busiest" hour: the page says so and names none. */
export const ORDERS_TO_NAME_BUSIEST = 100;

/** How many hours the title names together: "9 to 11". */
const SPAN_HOURS = 2;

const DAY_HOURS = 24;

/** Sunday first, as a date's getUTCDay counts. */
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const sum = (numbers: readonly number[]) => numbers.reduce((total, n) => total + n, 0);

/** The part of the day an hour belongs to, as people say it. */
function dayPart(hour: number): string {
  if (hour >= 5 && hour < 12) return "in the morning";
  if (hour >= 12 && hour < 17) return "in the afternoon";
  if (hour >= 17 && hour < 20) return "in the evening";
  return "at night";
}

const clockHour = (hour: number) => hour % 12 || 12;

/** 21 to 23 is "9 to 11 at night"; 11 to 13 is "11 in the morning to 1 in the afternoon". */
export function hoursInWords(start: number, end: number): string {
  const from = dayPart(start % DAY_HOURS);
  // The last hour inside the span names its part: 18 to 20 ends in the evening, not at night.
  const to = dayPart((end + DAY_HOURS - 1) % DAY_HOURS);
  return `${clockHour(start)}${from === to ? "" : ` ${from}`} to ${clockHour(end)} ${to}`;
}

export interface BusiestHours {
  /** The hours of the span, 0 to 23; past midnight it carries on at 0. */
  hours: number[];
  /** "9 to 11 at night" */
  words: string;
  /** Its share of every order, 0 to 1. */
  share: number;
}

/** The two hours in a row with the most orders, Baghdad time; null when there are too few orders to say. */
export function busiestHours(hourlyCounts: readonly number[]): BusiestHours | null {
  const total = sum(hourlyCounts);
  if (hourlyCounts.length !== DAY_HOURS || total < ORDERS_TO_NAME_BUSIEST) return null;
  const spanFrom = (start: number) => Array.from({ length: SPAN_HOURS }, (_, i) => (start + i) % DAY_HOURS);
  const ordersFrom = (start: number) => sum(spanFrom(start).map((hour) => hourlyCounts[hour]));
  let best = 0;
  for (let start = 1; start < DAY_HOURS; start++) if (ordersFrom(start) > ordersFrom(best)) best = start;
  return { hours: spanFrom(best), words: hoursInWords(best, best + SPAN_HOURS), share: ordersFrom(best) / total };
}

export interface WeekdayOrders {
  /** 0 is Sunday. */
  weekday: number;
  name: string;
  count: number;
}

/** The orders of each weekday, Sunday to Saturday, from the year's days. */
export function weekdayOrders(days: ReadonlyArray<{ date: string; count: number }>): WeekdayOrders[] {
  const counts = WEEKDAYS.map(() => 0);
  // A day key is a Baghdad calendar day: read as a plain date, not in the browser's zone.
  for (const day of days) counts[new Date(day.date).getUTCDay()] += day.count;
  return WEEKDAYS.map((name, weekday) => ({ weekday, name, count: counts[weekday] }));
}

/** The weekday with the most orders; null when there are too few to say, or two share the top. */
export function busiestWeekday(weekdays: readonly WeekdayOrders[]): WeekdayOrders | null {
  if (sum(weekdays.map((day) => day.count)) < ORDERS_TO_NAME_BUSIEST) return null;
  const [first, second] = [...weekdays].sort((a, b) => b.count - a.count);
  return first.count > second.count ? first : null;
}

/** Why no hour or day is named. */
export function tooFewWords(total: number): string {
  return `Only ${formatCount(total)} ${total === 1 ? "order" : "orders"} so far. From ${ORDERS_TO_NAME_BUSIEST} on, this names the busiest.`;
}
