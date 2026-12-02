"use client";

// Client half of `booking_slots`: the day strip and the time grid. Both
// are drawn from the calendar read after mount; until it arrives the strip
// shows quiet placeholders, never made-up times.

import { useEffect, useId, useRef, type CSSProperties } from "react";
import {
  baghdadDate,
  clock12,
  dayPart,
  daySummaries,
  slotsForDay,
  type BookingSettings,
  type DayPart,
  type LocaleCode,
  type Slot,
} from "@scheniders/shared";
import { bookingString, dayPartWord } from "./helpers/booking-strings";
import { bookingMinutes, type BookingService } from "./helpers/booking-services";
import { bookingNow, useBooking, useBookingAvailability, useSlotQuery } from "./helpers/booking-store";
import { ICONS, Icon, StepHeading, dayOfMonth, dayWord } from "./helpers/booking-ui";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";

const PARTS: DayPart[] = ["morning", "afternoon", "evening"];

function Empty({ children }: { children: string }) {
  return (
    <p
      data-i18n-field
      className="mt-3 p-4 text-center font-bk-body text-[13.5px] leading-[1.8] text-bk-ink-soft"
      style={{ borderRadius: 20, background: "var(--bk-accent, #f3ece2)" }}
    >
      {children}
    </p>
  );
}

export function BookingSlotsClient({
  tenantId,
  services,
  settings,
  heading,
  showLegend,
  locale,
}: {
  tenantId: string;
  services: BookingService[];
  settings: BookingSettings;
  heading: string;
  showLegend: boolean;
  locale: LocaleCode;
}) {
  useBookingAvailability(tenantId);
  const status = useBooking((s) => s.status);
  const staffCount = useBooking((s) => s.staff.length);
  const serviceIds = useBooking((s) => s.serviceIds);
  const date = useBooking((s) => s.date);
  const start = useBooking((s) => s.start);
  const setDate = useBooking((s) => s.setDate);
  const setStart = useBooking((s) => s.setStart);
  const focusTick = useBooking((s) => s.focusTick);
  const query = useSlotQuery(services, settings);
  const headingId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const rtl = readsRtl(locale);

  const days = query ? daySummaries(query) : [];
  const firstOpen = days.find((d) => d.status === "open")?.date ?? null;
  const current = days.find((d) => d.date === date && d.status === "open") ? date : null;
  const slots: Slot[] = query && current ? slotsForDay(query, current) : [];
  const startFree = start !== null && slots.some((s) => s.free && s.start === start);

  // Open on the first day with a free time; let go of a time that stopped fitting.
  useEffect(() => {
    if (query && !current && firstOpen) setDate(firstOpen);
  }, [query, current, firstOpen, setDate]);
  useEffect(() => {
    if (query && current && start !== null && !startFree) setStart(null);
  }, [query, current, start, startFree, setStart]);

  // The chosen day (the hero chip may pick one a week out) is brought into
  // view inside the strip, without moving the page.
  useEffect(() => {
    const strip = stripRef.current;
    const chosen = strip?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!strip || !chosen) return;
    const s = strip.getBoundingClientRect();
    const c = chosen.getBoundingClientRect();
    if (c.left < s.left) strip.scrollLeft -= s.left - c.left + 18;
    else if (c.right > s.right) strip.scrollLeft += c.right - s.right + 18;
  }, [current, query]);

  // The hero chip asks for the grid: bring it into view.
  useEffect(() => {
    if (focusTick === 0) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    sectionRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [focusTick]);

  const { minutes, chosen } = bookingMinutes(services, serviceIds);
  const today = baghdadDate(bookingNow());
  const sub = chosen ? bookingString("when_fits", locale, { n: minutes }) : bookingString("when_sub", locale);

  return (
    <section ref={sectionRef} id="book-when" data-booking-slots aria-labelledby={headingId} className="mx-auto max-w-2xl scroll-mt-[70px] px-[18px] pt-[34px]">
      <StepHeading n={staffCount >= 2 ? 3 : 2} heading={heading} sub={sub} id={headingId} locale={locale} />
      {status === "error" ? (
        <Empty>{bookingString("load_failed", locale)}</Empty>
      ) : !query ? (
        <div aria-busy className={cn("-mx-[18px] flex gap-2 overflow-hidden px-[18px] pb-1.5 pt-0.5", rtl && "[direction:rtl]")}>
          <span className="sr-only">{bookingString("loading_times", locale)}</span>
          {Array.from({ length: 6 }, (_, i) => (
            <i key={i} className="h-[82px] w-[62px] flex-none animate-pulse rounded-[22px] bg-bk-surface-alt motion-reduce:animate-none" />
          ))}
        </div>
      ) : (
        <>
          <div
            ref={stripRef}
            role="group"
            aria-label={heading}
            className={cn("-mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-1.5 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", rtl && "[direction:rtl]")}
          >
            {days.map((d) => {
              const on = d.date === current;
              const note = d.status === "closed" ? bookingString("closed", locale) : d.status === "full" ? bookingString("full", locale) : bookingString("n_times", locale, { n: d.free });
              return (
                <button
                  key={d.date}
                  type="button"
                  data-booking-day={d.date}
                  data-booking-press
                  aria-pressed={on}
                  disabled={d.status !== "open"}
                  onClick={() => setDate(d.date)}
                  className={cn(
                    "flex h-[82px] w-[62px] flex-none flex-col items-center justify-center gap-0.5 rounded-[22px] transition-[background-color,color,transform] duration-300 disabled:cursor-default disabled:opacity-40 motion-reduce:transition-none",
                    on ? "-translate-y-[3px] bg-bk-ink text-bk-surface" : "bg-bk-surface-alt text-bk-ink",
                  )}
                  style={on ? undefined : { boxShadow: "inset 0 0 0 1.5px var(--bk-divider, #d7e4df)" }}
                >
                  <small data-i18n-field className={cn("font-bk-body text-[11.5px] font-semibold", on ? "opacity-75" : "text-bk-ink-soft")}>
                    {dayWord(d.date, today, locale)}
                  </small>
                  <b className="font-bk-body text-[22px] font-bold tabular-nums">{dayOfMonth(d.date)}</b>
                  <em data-i18n-field className={cn("font-bk-body text-[10.5px] not-italic", on ? "opacity-75" : "text-bk-ink-soft")}>
                    {note}
                  </em>
                </button>
              );
            })}
          </div>
          {!current ? (
            <Empty>{firstOpen ? bookingString("pick_day", locale) : bookingString("taken_none", locale)}</Empty>
          ) : !slots.some((s) => s.free) ? (
            <Empty>{bookingString("day_full", locale)}</Empty>
          ) : (
            <div key={`${current}-${minutes}`}>
              {PARTS.map((part) => {
                const list = slots.filter((s) => dayPart(s.start) === part);
                if (list.length === 0) return null;
                return (
                  <div key={part}>
                    <p className={cn("mx-1 mb-2 mt-3.5 flex items-center gap-1.5 font-bk-body text-[12.5px] font-semibold text-bk-ink-soft", rtl && "[direction:rtl]")}>
                      <Icon d={part === "evening" ? ICONS.moon : ICONS.sun} className="size-4" />
                      <span data-i18n-field>{dayPartWord(part, locale)}</span>
                    </p>
                    <div className={cn("grid grid-cols-4 gap-2", rtl && "[direction:rtl]")}>
                      {list.map((s, i) => {
                        const on = s.free && s.start === start;
                        const clock = clock12(s.start);
                        return s.free ? (
                          <button
                            key={s.start}
                            type="button"
                            data-booking-slot={s.start}
                            data-booking-pop
                            aria-pressed={on}
                            onClick={() => setStart(s.start)}
                            className={cn(
                              "h-[46px] rounded-2xl font-bk-body text-[15px] font-semibold tabular-nums transition-[background-color,color,transform] duration-300 motion-reduce:transition-none",
                              on && "scale-105",
                            )}
                            style={
                              {
                                "--bk-bk-d": `${i * 25}ms`,
                                background: on ? "var(--bk-primary, #0f766e)" : "var(--bk-primary-soft, #e4f0eb)",
                                color: on ? "var(--bk-on-primary, #ffffff)" : "var(--bk-primary-active, #0b5a54)",
                              } as CSSProperties
                            }
                          >
                            <bdi dir="ltr">{clock}</bdi>
                          </button>
                        ) : (
                          <button
                            key={s.start}
                            type="button"
                            disabled
                            data-booking-slot-booked={s.start}
                            aria-label={bookingString("time_booked", locale, { time: clock })}
                            className="h-[46px] cursor-default rounded-2xl font-bk-body text-[15px] font-semibold tabular-nums text-bk-ink-faint line-through"
                            style={{ boxShadow: "inset 0 0 0 1.5px var(--bk-divider, #d7e4df)" }}
                          >
                            <bdi dir="ltr">{clock}</bdi>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {showLegend && (
            <div className={cn("mx-1 mt-2.5 flex gap-3.5 font-bk-body text-[11.5px] text-bk-ink-soft", rtl && "[direction:rtl]")}>
              <span className={cn("flex items-center gap-1.5", rtl && "[direction:rtl]")}>
                <i className="size-3 rounded" style={{ background: "var(--bk-primary-soft, #e4f0eb)" }} />
                <span data-i18n-field>{bookingString("free", locale)}</span>
              </span>
              <span className={cn("flex items-center gap-1.5", rtl && "[direction:rtl]")}>
                <i className="size-3 rounded" style={{ boxShadow: "inset 0 0 0 1.5px var(--bk-divider, #d7e4df)" }} />
                <span data-i18n-field>{bookingString("booked", locale)}</span>
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
