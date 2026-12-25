// =====================================================================
// booking-ui — small drawing pieces the Booking sections share (T10)
// =====================================================================
// Server-safe (no hooks): icons, the price tag, the numbered step heading
// and the words for a day and a time. Times are Baghdad wall time, 12-hour,
// with «الصبح / الظهر / المسا» and Western digits kept left to right.
// =====================================================================

import {
  CONTACT_WEEKDAY_NAMES,
  addDays,
  clock12,
  dayPart,
  weekdayOf,
  type LocaleCode,
} from "@scheniders/shared";
import { bookingString, dayPartWord } from "./booking-strings";
import { formatPriceParts } from "./format";
import { readsRtl } from "./reading";
import { cn } from "./utils";

export const ICONS = {
  clock: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM12 8v4l3 2",
  calendar: "M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 10h16M9 3v4M15 3v4",
  check: "M5 12.5l4.5 4.5L19 7",
  close: "M6 6l12 12M18 6L6 18",
  shield: "M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  sun: "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
  cash: "M6 6h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z",
  undo: "M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4",
} as const;

export function Icon({ d, className, strokeWidth = 1.8 }: { d: string; className?: string; strokeWidth?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("block size-[22px] flex-none", className)}
    >
      <path d={d} />
    </svg>
  );
}

/** «25,000 د.ع» with the currency set smaller, kept left to right. */
export function PriceTag({ amount, locale, className }: { amount: number; locale: LocaleCode; className?: string }) {
  const { amount: n, currency } = formatPriceParts(amount, locale);
  return (
    <bdi dir="ltr" className={cn("whitespace-nowrap font-bk-body font-bold tabular-nums", className)}>
      {n}
      <small className="ms-[3px] text-[0.72em] font-medium">{currency}</small>
    </bdi>
  );
}

/** The round step number, the heading and its line. */
export function StepHeading({
  n,
  heading,
  sub,
  subField = "",
  id,
  locale,
}: {
  n: number;
  /** The section's own `heading_i18n`. */
  heading: string;
  sub: string;
  /** The field the line is written in, when the merchant writes it. */
  subField?: "sub_i18n" | "";
  id: string;
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  return (
    <div data-booking-reveal className={cn("mb-3 flex items-center gap-2.5", rtl && "[direction:rtl]")}>
      <b
        aria-hidden
        className="grid size-[30px] flex-none place-items-center rounded-full font-bk-body text-sm font-bold tabular-nums"
        style={{ background: "var(--bk-primary, #0f766e)", color: "var(--bk-on-primary, #ffffff)" }}
      >
        {n}
      </b>
      <div className={rtl ? "text-right" : "text-left"}>
        <h2 id={id} data-i18n-field="heading_i18n" className="font-bk-display text-[26px] font-semibold leading-[1.45] text-bk-ink">
          {heading}
        </h2>
        {sub && (
          <p data-i18n-field={subField} className="mt-0.5 font-bk-body text-[12.5px] text-bk-ink-soft">
            {sub}
          </p>
        )}
      </div>
    </div>
  );
}

/** «اليوم» / «باچر» / «الخميس». */
export function dayWord(date: string, today: string, locale: LocaleCode): string {
  if (date === today) return bookingString("today", locale);
  if (date === addDays(today, 1)) return bookingString("tomorrow", locale);
  return CONTACT_WEEKDAY_NAMES[weekdayOf(date)][locale];
}

/** «، » in Arabic and Kurdish, ", " in English. */
export function wordComma(locale: LocaleCode): string {
  return readsRtl(locale) ? "، " : ", ";
}

/** The day of the month, from "YYYY-MM-DD". */
export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10));
}

/** «30/11». */
export function dayMonth(date: string): string {
  return `${dayOfMonth(date)}/${Number(date.slice(5, 7))}`;
}

/** «10:30 الصبح», the clock kept left to right inside the words. */
export function TimeWords({ start, end, locale, className }: { start: number; end?: number; locale: LocaleCode; className?: string }) {
  const clock = end === undefined ? clock12(start) : `${clock12(start)} - ${clock12(end)}`;
  return (
    <span data-i18n-field className={className}>
      <bdi dir="ltr" className="tabular-nums">
        {clock}
      </bdi>{" "}
      {dayPartWord(dayPart(start), locale)}
    </span>
  );
}

/** Reveal-on-scroll and the small motions, hooked by data attributes. */
export const BOOKING_CSS = `
@keyframes bk-bk-rise{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
@keyframes bk-bk-zoom{from{transform:scale(1.12)}}
@keyframes bk-bk-ping{70%{box-shadow:0 0 0 12px rgb(15 118 110 / 0)}100%{box-shadow:0 0 0 0 rgb(15 118 110 / 0)}}
@keyframes bk-bk-pop{from{opacity:0;transform:scale(.8)}}
@keyframes bk-bk-draw{to{stroke-dashoffset:0}}
@media (prefers-reduced-motion:no-preference){
[data-booking-rise]{opacity:0;animation:bk-bk-rise .9s cubic-bezier(.22,.9,.24,1) forwards;animation-delay:var(--bk-bk-d,0ms)}
[data-booking-zoom]{animation:bk-bk-zoom 16s ease-out both}
[data-booking-ping]::after{content:"";position:absolute;inset:0;border-radius:50%;box-shadow:0 0 0 0 rgb(15 118 110 / .5);animation:bk-bk-ping 2.4s ease-out infinite}
[data-booking-pop]{animation:bk-bk-pop .45s cubic-bezier(.34,1.56,.64,1) both;animation-delay:var(--bk-bk-d,0ms)}
[data-booking-ring]{stroke-dasharray:327;stroke-dashoffset:327;animation:bk-bk-draw 1.1s cubic-bezier(.22,.9,.24,1) .2s forwards}
[data-booking-tick]{stroke-dasharray:40;stroke-dashoffset:40;animation:bk-bk-draw .5s cubic-bezier(.22,.9,.24,1) 1.1s forwards}
[data-booking-press]{transition:transform .25s cubic-bezier(.34,1.56,.64,1)}
[data-booking-press]:active{transform:scale(.95)}
}
`;

/** The frosted look of the chip and the booking bar. */
export const GLASS_STYLE = {
  background: "color-mix(in srgb, var(--bk-surface, #f6f8f5) 74%, transparent)",
  WebkitBackdropFilter: "blur(18px) saturate(170%)",
  backdropFilter: "blur(18px) saturate(170%)",
  boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--bk-surface-alt, #ffffff) 60%, transparent), 0 8px 24px -12px rgb(20 38 36 / 0.35)",
} as const;
