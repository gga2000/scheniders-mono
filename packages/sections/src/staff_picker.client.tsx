"use client";

// Client half of `staff_picker`: the row of staff chips. Staff come from
// the calendar read after mount, so the row appears once it has loaded.

import { useId } from "react";
import { candidateStaff, type BookingStaff, type LocaleCode } from "@scheniders/shared";
import { bookingString } from "./helpers/booking-strings";
import type { BookingService } from "./helpers/booking-services";
import { useBooking, useBookingAvailability } from "./helpers/booking-store";
import { StepHeading } from "./helpers/booking-ui";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";

/** What a staff member does, in two names at most. */
function staffLine(s: BookingStaff, services: BookingService[], locale: LocaleCode): string {
  if (s.service_ids.length === 0) return bookingString("does_all", locale);
  const names = services.filter((x) => s.service_ids.includes(x.id)).map((x) => x.name);
  if (names.length === 0) return "";
  const joiner = readsRtl(locale) ? " و" : " & ";
  return names.length > 2 ? `${names.slice(0, 2).join("، ")}...` : names.join(joiner);
}

function initial(name: string): string {
  return Array.from(name.trim())[0] ?? "?";
}

export function StaffPickerClient({
  tenantId,
  services,
  heading,
  sub,
  showServices,
  locale,
}: {
  tenantId: string;
  services: BookingService[];
  heading: string;
  sub: string;
  showServices: boolean;
  locale: LocaleCode;
}) {
  useBookingAvailability(tenantId);
  const staff = useBooking((s) => s.staff);
  const choice = useBooking((s) => s.choice);
  const setChoice = useBooking((s) => s.setChoice);
  const serviceIds = useBooking((s) => s.serviceIds);
  const headingId = useId();
  const rtl = readsRtl(locale);

  if (staff.length < 2) return null;

  const chips: Array<{ id: string; name: string; line: string; mark: string; able: boolean }> = [
    { id: "any", name: bookingString("anyone", locale), line: bookingString("soonest", locale), mark: "?", able: true },
    ...staff.map((s) => ({
      id: s.id,
      name: s.name,
      line: showServices ? staffLine(s, services, locale) : "",
      mark: initial(s.name),
      able: candidateStaff(staff, serviceIds, s.id).length > 0,
    })),
  ];

  return (
    <section data-staff-picker aria-labelledby={headingId} className="mx-auto max-w-2xl px-[18px] pt-[34px]">
      <StepHeading n={2} heading={heading} sub={sub} subField="sub_i18n" id={headingId} locale={locale} />
      <div
        role="group"
        aria-labelledby={headingId}
        className={cn("-mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-1 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", rtl && "[direction:rtl]")}
      >
        {chips.map((c) => {
          const on = choice === c.id;
          return (
            <button
              key={c.id}
              type="button"
              data-booking-staff={c.id}
              data-booking-press
              aria-pressed={on}
              disabled={!c.able}
              onClick={() => setChoice(c.id)}
              className={cn(
                "flex h-[52px] flex-none items-center gap-2 rounded-full bg-bk-surface-alt font-bk-body text-sm font-semibold text-bk-ink transition-[box-shadow] duration-300 disabled:opacity-40 motion-reduce:transition-none",
                rtl ? "[direction:rtl] pl-4 pr-2 text-right" : "pl-2 pr-4 text-left",
              )}
              style={{ boxShadow: on ? "inset 0 0 0 2px var(--bk-primary, #0f766e)" : "inset 0 0 0 1.5px var(--bk-divider, #d7e4df)" }}
            >
              <i
                aria-hidden
                className="grid size-9 flex-none place-items-center rounded-full font-bk-display text-[15px] font-semibold not-italic"
                style={
                  on
                    ? { background: "var(--bk-primary, #0f766e)", color: "var(--bk-on-primary, #ffffff)" }
                    : { background: "var(--bk-accent, #f3ece2)", color: "var(--bk-on-accent, #142624)" }
                }
              >
                {c.mark}
              </i>
              <span>
                <span data-i18n-field className="block">
                  {c.name}
                </span>
                {c.line && (
                  <small data-i18n-field className="block text-[11px] font-normal leading-snug text-bk-ink-soft">
                    {c.line}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
