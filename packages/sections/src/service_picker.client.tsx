"use client";

// Client half of `service_picker`: the service cards, the tally of minutes
// and price, and the bar that fills as the minutes add up. A link from a
// service's own page (`?service=<id>#book`) arrives with it chosen.

import Image from "next/image";
import { useEffect, useId, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { bookingString, servicesCount } from "./helpers/booking-strings";
import type { BookingService } from "./helpers/booking-services";
import { useBooking, useBookingAvailability } from "./helpers/booking-store";
import { ICONS, Icon, PriceTag, StepHeading } from "./helpers/booking-ui";
import { isOptimizableImageHost } from "./helpers/image";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";

/** The bar is full at three hours of services. */
const BAR_FULL_MINUTES = 180;

export function ServicePickerClient({
  tenantId,
  services,
  heading,
  sub,
  showImages,
  locale,
}: {
  tenantId: string;
  services: BookingService[];
  heading: string;
  sub: string;
  showImages: boolean;
  locale: LocaleCode;
}) {
  useBookingAvailability(tenantId);
  const serviceIds = useBooking((s) => s.serviceIds);
  const toggle = useBooking((s) => s.toggleService);
  const selectService = useBooking((s) => s.selectService);
  const rtl = readsRtl(locale);
  const headingId = useId();

  // Arriving from a service's page: that service is already chosen.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("service");
    if (wanted && services.some((s) => s.id === wanted)) selectService(wanted);
  }, [services, selectService]);

  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const minutes = chosen.reduce((n, s) => n + s.minutes, 0);
  const price = chosen.reduce((n, s) => n + s.price, 0);

  return (
    <section id="book" data-service-picker aria-labelledby={headingId} className="mx-auto max-w-2xl px-[18px] pt-[34px]">
      <StepHeading n={1} heading={heading} sub={sub} subField="sub_i18n" id={headingId} locale={locale} />
      <div className="grid gap-2.5">
        {services.map((s, i) => {
          const on = serviceIds.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              data-booking-service={s.id}
              data-booking-press
              aria-pressed={on}
              aria-label={bookingString("pick_service", locale, { name: s.name })}
              onClick={() => toggle(s.id)}
              className={cn(
                "flex w-full items-center gap-3 bg-bk-surface-alt py-2 transition-[box-shadow,background-color] duration-300 motion-reduce:transition-none",
                rtl ? "[direction:rtl] pl-3.5 pr-2 text-right" : "pl-2 pr-3.5 text-left",
                !showImages || !s.image ? (rtl ? "pr-4" : "pl-4") : null,
              )}
              style={
                {
                  borderRadius: 26,
                  boxShadow: on ? "inset 0 0 0 2px var(--bk-primary, #0f766e)" : "inset 0 0 0 1.5px var(--bk-divider, #d7e4df)",
                  "--bk-bk-d": `${i * 60}ms`,
                } as CSSProperties
              }
            >
              {showImages && s.image && (
                <span className="relative size-[72px] flex-none overflow-hidden rounded-[20px]">
                  <Image src={s.image} alt="" fill sizes="72px" unoptimized={!isOptimizableImageHost(s.image)} className="object-cover" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <b data-i18n-field className="block font-bk-display text-[16.5px] font-semibold leading-normal text-bk-ink">
                  {s.name}
                </b>
                {s.line && (
                  <small data-i18n-field className="block font-bk-body text-xs leading-relaxed text-bk-ink-soft">
                    {s.line}
                  </small>
                )}
                <span className={cn("mt-1 flex items-center gap-2", rtl && "[direction:rtl]")}>
                  <span
                    className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2.5 font-bk-body text-xs font-semibold", rtl && "[direction:rtl]")}
                    style={{ background: "var(--bk-primary-soft, #e4f0eb)", color: "var(--bk-primary-active, #0b5a54)" }}
                  >
                    <Icon d={ICONS.clock} className="size-[13px]" />
                    <span data-i18n-field>{bookingString("minutes", locale, { n: s.minutes })}</span>
                  </span>
                  <PriceTag amount={s.price} locale={locale} className="text-[14.5px] text-bk-ink" />
                </span>
              </span>
              <span
                aria-hidden
                className={cn(
                  "grid size-[30px] flex-none place-items-center rounded-full transition-[background-color,box-shadow,transform] duration-300 motion-reduce:transition-none",
                  on && "scale-105",
                )}
                style={{
                  background: on ? "var(--bk-primary, #0f766e)" : "transparent",
                  boxShadow: on ? "none" : "inset 0 0 0 2px var(--bk-divider, #bcd3cc)",
                  color: "var(--bk-on-primary, #ffffff)",
                }}
              >
                <Icon d={ICONS.check} strokeWidth={2.6} className={cn("size-4 transition-opacity duration-200", on ? "opacity-100" : "opacity-0")} />
              </span>
            </button>
          );
        })}
      </div>
      <div
        data-booking-tally
        aria-live="polite"
        className={cn("mt-2.5 flex items-center justify-between px-4 py-3 font-bk-body text-[13.5px] font-semibold text-bk-ink", rtl && "[direction:rtl]")}
        style={{ borderRadius: 20, background: "var(--bk-accent, #f3ece2)", color: "var(--bk-on-accent, #142624)" }}
      >
        <span data-i18n-field>
          {chosen.length === 0 ? (
            bookingString("nothing_yet", locale)
          ) : (
            <>
              {servicesCount(chosen.length, locale)} · {bookingString("minutes", locale, { n: minutes })}
            </>
          )}
        </span>
        {chosen.length > 0 && <PriceTag amount={price} locale={locale} />}
      </div>
      <div aria-hidden className={cn("mt-2 flex h-2 overflow-hidden rounded-lg", rtl && "justify-end")} style={{ background: "rgb(20 38 36 / 0.08)" }}>
        <i
          className="block h-full rounded-lg transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${Math.min(100, (minutes / BAR_FULL_MINUTES) * 100)}%`, background: "var(--bk-primary, #0f766e)" }}
        />
      </div>
    </section>
  );
}
