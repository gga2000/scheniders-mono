// =====================================================================
// Section — booking_info
// =====================================================================
// The calm facts under the time grid: you pay at the shop (nothing now),
// how to change or cancel (a WhatsApp message to the shop, before the
// store's cancel notice), and the opening hours as the shop set them.
// Every line comes from the store's own settings: the hours card is drawn
// only once hours exist, the change tile only with a WhatsApp number.
// No reminder tile: reminders are not sent yet, so none is promised.
// =====================================================================

import { z } from "zod";
import {
  CONTACT_WEEKDAY_NAMES,
  resolveI18n,
  type BookingSettings,
  type BookingWeekday,
  type LocaleCode,
} from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { bookingServices, storeBookingSettings } from "./helpers/booking-services";
import { bookingString, noticeWords } from "./helpers/booking-strings";
import { ICONS, Icon, TimeWords } from "./helpers/booking-ui";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";
import { resolveTenantWhatsapp, whatsappDigits } from "./helpers/whatsapp";

const schema = z.object({
  show_pay: z.boolean(),
  show_change: z.boolean(),
  show_hours: z.boolean(),
  hours_heading_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  show_pay: true,
  show_change: true,
  show_hours: true,
  hours_heading_i18n: { ar: "أوقات الدوام", en: "Opening hours", ku: "کاتی کارکردن" },
};

/** The Iraqi week, Saturday first. */
const WEEK: BookingWeekday[] = ["sat", "sun", "mon", "tue", "wed", "thu", "fri"];

interface HoursRow {
  from: BookingWeekday;
  to: BookingWeekday;
  hours: { open: number; close: number } | null;
}

/** Runs of days with the same hours: «السبت إلى الخميس», «الجمعة». */
export function hoursRows(settings: BookingSettings): HoursRow[] {
  const rows: HoursRow[] = [];
  for (const day of WEEK) {
    const hours = settings.hours[day];
    const last = rows[rows.length - 1];
    const same = last && (last.hours === null ? hours === null : hours !== null && last.hours.open === hours.open && last.hours.close === hours.close);
    if (last && same) last.to = day;
    else rows.push({ from: day, to: day, hours });
  }
  return rows;
}

function daysLabel(row: HoursRow, locale: LocaleCode): string {
  const from = CONTACT_WEEKDAY_NAMES[row.from][locale];
  if (row.from === row.to) return from;
  const to = CONTACT_WEEKDAY_NAMES[row.to][locale];
  const joiner = locale === "en" ? " to " : locale === "ku" ? " تا " : " إلى ";
  return `${from}${joiner}${to}`;
}

function Tile({ icon, title, sub, href, rtl }: { icon: string; title: string; sub: string; href?: string; rtl: boolean }) {
  const inner = (
    <>
      <span className="text-bk-primary">
        <Icon d={icon} />
      </span>
      <p className="min-w-0 flex-1 font-bk-body text-[13.5px] leading-relaxed">
        <b data-i18n-field className="block font-semibold text-bk-ink">
          {title}
        </b>
        <span data-i18n-field className="text-bk-ink-soft">
          {sub}
        </span>
      </p>
    </>
  );
  const cls = cn("flex items-center gap-3 p-3.5", rtl ? "[direction:rtl] text-right" : "text-left");
  const style = { borderRadius: 22, background: "var(--bk-primary-soft, #e4f0eb)" };
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" data-booking-tile className={cls} style={style}>
      {inner}
    </a>
  ) : (
    <div data-booking-tile className={cls} style={style}>
      {inner}
    </div>
  );
}

function BookingInfoRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const settings = storeBookingSettings(ctx.tenant);
  if (!settings || bookingServices(ctx.products).length === 0) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);
  const changeHref = whatsapp
    ? `https://wa.me/${whatsappDigits(whatsapp)}?text=${encodeURIComponent(bookingString("change_whatsapp", locale))}`
    : null;
  const hoursHeading = resolveI18n(props.hours_heading_i18n, locale).trim() || bookingString("hours_heading", locale);
  const tiles = props.show_pay || (props.show_change && changeHref);

  return (
    <div data-booking-info className="mx-auto max-w-2xl">
      {tiles && (
        <div className="grid gap-2 px-[18px] pt-[30px]">
          {props.show_pay && <Tile icon={ICONS.cash} title={bookingString("tile_pay", locale)} sub={bookingString("tile_pay_sub", locale)} rtl={rtl} />}
          {props.show_change && changeHref && (
            <Tile
              icon={ICONS.undo}
              title={bookingString("tile_change", locale)}
              sub={bookingString("tile_change_sub", locale, { time: noticeWords(settings.cancelNotice, locale) })}
              href={changeHref}
              rtl={rtl}
            />
          )}
        </div>
      )}
      {props.show_hours && (
        <div data-booking-hours className="mx-[18px] mt-[30px] px-[18px] pb-3 pt-[18px]" style={{ borderRadius: 28, background: "var(--bk-accent, #f3ece2)", color: "var(--bk-on-accent, #142624)" }}>
          <h3 data-i18n-field="hours_heading_i18n" className={cn("mb-1.5 font-bk-display text-[19px] font-semibold leading-snug", rtl ? "text-right" : "text-left")}>
            {hoursHeading}
          </h3>
          {hoursRows(settings).map((row, i) => (
            <div
              key={row.from}
              className={cn("flex justify-between gap-3 py-2 font-bk-body text-[13.5px]", rtl && "[direction:rtl]", i > 0 && "border-t")}
              style={i > 0 ? { borderColor: "rgb(20 38 36 / 0.08)" } : undefined}
            >
              <span data-i18n-field>{daysLabel(row, locale)}</span>
              {row.hours ? (
                <span className={cn("flex gap-1", rtl && "[direction:rtl]")}>
                  <TimeWords start={row.hours.open} locale={locale} />
                  <span aria-hidden>-</span>
                  <TimeWords start={row.hours.close} locale={locale} />
                </span>
              ) : (
                <span data-i18n-field>{bookingString("closed", locale)}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const definition: SectionDefinition<Props> = {
  type: "booking_info",
  category: "content",
  name: { en: "Booking info", ar: "معلومات الحجز" },
  description: {
    en: "Pay at the shop, how to change or cancel (a WhatsApp message before your cancel notice), and your opening hours, all from your settings.",
    ar: "الدفع بالمحل، شلون يغيّر أو يلغي (رسالة واتساب قبل مهلة الإلغاء)، وأوقات دوامك، كلها من إعداداتك.",
  },
  thumbnail: "/sections/booking_info.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: BookingInfoRender,
};

registerSection(definition);
export default definition;
