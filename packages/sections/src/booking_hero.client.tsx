"use client";

// Client half of `booking_hero`: the glass "next free time" chip. It reads
// the same calendar as the time grid, so it is always one of the times the
// grid shows as free. Tapping it picks that time (and, before any service
// is chosen, the shortest service it was worked out for) and scrolls there.

import { baghdadDate, nextFreeSlot, type BookingSettings, type LocaleCode } from "@scheniders/shared";
import { bookingString } from "./helpers/booking-strings";
import { shortestService, type BookingService } from "./helpers/booking-services";
import { bookingNow, useBooking, useBookingAvailability, useSlotQuery } from "./helpers/booking-store";
import { GLASS_STYLE, ICONS, Icon, TimeWords, dayWord, wordComma } from "./helpers/booking-ui";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";

export function BookingHeroChip({
  tenantId,
  services,
  settings,
  locale,
}: {
  tenantId: string;
  services: BookingService[];
  settings: BookingSettings;
  locale: LocaleCode;
}) {
  useBookingAvailability(tenantId);
  const status = useBooking((s) => s.status);
  const serviceIds = useBooking((s) => s.serviceIds);
  const selectService = useBooking((s) => s.selectService);
  const pick = useBooking((s) => s.pick);
  const focusTimes = useBooking((s) => s.focusTimes);
  const query = useSlotQuery(services, settings);
  const next = query ? nextFreeSlot(query) : null;
  const rtl = readsRtl(locale);
  const today = baghdadDate(bookingNow());

  if (status === "error") return null;

  const go = () => {
    if (!next) return;
    if (serviceIds.length === 0) {
      const first = shortestService(services);
      if (first) selectService(first.id);
    }
    pick(next.date, next.slot.start);
    focusTimes();
  };

  return (
    <button
      type="button"
      data-booking-next
      data-booking-press
      onClick={go}
      disabled={!next}
      aria-live="polite"
      className={cn(
        "absolute inset-x-3.5 bottom-3.5 flex items-center gap-3 p-3 disabled:cursor-default",
        rtl ? "flex-row-reverse pr-4 text-right" : "pl-4 text-left",
      )}
      style={{ ...GLASS_STYLE, borderRadius: 26 }}
    >
      <i
        data-booking-ping
        className="relative grid size-11 flex-none place-items-center rounded-full"
        style={{ background: "var(--bk-primary, #0f766e)", color: "var(--bk-on-primary, #ffffff)" }}
      >
        <Icon d={ICONS.clock} />
      </i>
      <p className="min-w-0 flex-1 font-bk-body text-xs leading-normal text-bk-ink-soft">
        <span data-i18n-field className="block">
          {bookingString("next_free", locale)}
        </span>
        <b className="block font-bk-display text-lg font-semibold text-bk-ink">
          {!query ? (
            <span data-i18n-field>{status === "ready" ? bookingString("next_none", locale) : "..."}</span>
          ) : next ? (
            <span data-i18n-field>
              {dayWord(next.date, today, locale)}{wordComma(locale)}<TimeWords start={next.slot.start} locale={locale} />
            </span>
          ) : (
            <span data-i18n-field>{bookingString("next_none", locale)}</span>
          )}
        </b>
      </p>
      {next && (
        <span className="flex h-10 flex-none items-center rounded-full bg-bk-ink px-3.5 font-bk-body text-[13px] font-semibold text-bk-surface">
          {bookingString("book_it", locale)}
        </span>
      )}
    </button>
  );
}
