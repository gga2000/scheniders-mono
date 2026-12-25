"use client";

// =====================================================================
// Road notice — what a shopper reads while the road to them is late
// =====================================================================
// The shop's reason, and the day the parcel comes instead of the usual
// one. Drawn only for a governorate a notice covers (`road_now`, put in
// the settings by withRoadNow); every other shopper sees nothing. The two
// days count from the moment the shopper looks, so they are filled in
// after mount, like the arrival day (pdp_express/arrival-day); until then,
// and for a shop that set no delivery time, it says how much later.
// =====================================================================

import { useEffect, useState, type ReactNode } from "react";
import { formatHours, resolveI18n, type ActiveRoadNotice, type I18nString, type LocaleCode } from "@scheniders/shared";
import { governorateLabel, resolveGovernorate } from "@scheniders/shared/governorates";
import { roadNoticeFor } from "@scheniders/shared/road-notice";
import { governorateDeliveryHours, type PromiseSettings } from "@scheniders/shared/service-promises";
import { MaterialIcon } from "./primitives";
import { readingRowClass, readingTextClass } from "./reading";
import { cn } from "./utils";

const WORDS = {
  instead: { ar: "يوصلك {late} بدل {usual}", en: "Arrives {late} instead of {usual}", ku: "لە {late} دەگات لەبری {usual}" },
  today: { ar: "طلب اليوم يوصلك {late} بدل {usual}", en: "Order today and it arrives {late} instead of {usual}", ku: "داواکاری ئەمڕۆ لە {late} دەگات لەبری {usual}" },
  later: { ar: "يتأخر {days} عن الوقت المعتاد", en: "{days} later than usual", ku: "{days} درەنگتر لە ئاسایی" },
  arrives: { ar: "يوصلك {late}", en: "Arrives {late}", ku: "{late} دەگات" },
  until: { ar: "يتأخر {days}، لحد {date}", en: "{days} later, until {date}", ku: "{days} درەنگتر، تا {date}" },
} satisfies Record<string, I18nString>;

const TAG: Record<LocaleCode, string> = { ar: "ar-IQ-u-nu-latn", en: "en-GB", ku: "ckb-IQ-u-nu-latn" };

function dayName(at: Date, locale: LocaleCode, withDate: boolean): string {
  return new Intl.DateTimeFormat(TAG[locale], {
    timeZone: "Asia/Baghdad",
    weekday: "long",
    ...(withDate ? { day: "numeric", month: "long" } : {}),
  }).format(at);
}

export interface ArrivalShift {
  /** The day it comes now, and the day it would have come. */
  late: string;
  usual: string;
  /** Both in one sentence, beside an order being placed: «يوصلك الأحد بدل الجمعة». */
  line: string;
  /** The same on top of the store, read by a shopper who may be waiting for an
   *  earlier order: «طلب اليوم يوصلك الأحد بدل الجمعة». */
  today: string;
}

/** Both days for an order placed at `now`. */
export function arrivalShift(settings: PromiseSettings, governorate: string, now: Date, locale: LocaleCode): ArrivalShift | null {
  const code = resolveGovernorate(governorate)?.code;
  if (!settings || !code) return null;
  const hours = governorateDeliveryHours(settings, code);
  const usualHours = governorateDeliveryHours({ ...settings, road_now: undefined }, code);
  if (hours === null || usualHours === null || hours <= usualHours) return null;
  const day = (h: number) => dayName(new Date(now.getTime() + h * 3_600_000), locale, hours >= 7 * 24);
  const [late, usual] = [day(hours), day(usualHours)];
  const say = (words: I18nString) => resolveI18n(words, locale).replace("{late}", late).replace("{usual}", usual);
  return { late, usual, line: say(WORDS.instead), today: say(WORDS.today) };
}

/** The notice itself, as the shopper sees it; the store editor shows it too. */
export function RoadNoticeFace({ where, text, note, shift, locale, bar, icon, className }: {
  where: string;
  text: string;
  /** Said when there are no two days to show. */
  note: string;
  shift?: ArrivalShift | null;
  locale: LocaleCode;
  bar?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  const side = readingTextClass(locale);
  const drawn = shift && !bar;
  return (
    <div
      role="note"
      data-road-notice=""
      className={cn(
        "flex items-center gap-3 bg-[#fff3d9] px-4 py-3 text-amber-950",
        bar ? "border-b border-[#f0d5a3]" : "rounded-bk-input border border-[#f0d5a3]",
        readingRowClass(locale),
        className,
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center self-start rounded-full bg-[#ffc55c]">
        {icon ?? <MaterialIcon name="local_shipping" className="text-xl" />}
      </span>
      <div className={cn("min-w-0 flex-1 font-bk-body", side)}>
        <p className={cn("text-pretty text-sm font-bold leading-snug", side)}>
          {where}: {text}
        </p>
        <p className={cn("mt-0.5 text-[13px] leading-snug", side, drawn && "sr-only")}>{(bar ? shift?.today : shift?.line) ?? note}</p>
        {drawn && (
          <div aria-hidden="true" className={cn("mt-2 flex items-center gap-2 whitespace-nowrap text-[13px] leading-none", readingRowClass(locale))}>
            <span className="text-amber-900/75 line-through">{shift.usual}</span>
            <span className="h-0 min-w-4 flex-1 border-t-2 border-dashed border-[#dba03c]" />
            <span className="rounded-full bg-amber-950 px-3 py-1.5 font-bold text-amber-50">
              {resolveI18n(WORDS.arrives, locale).replace("{late}", shift.late)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/** The notice for one shopper's governorate, or nothing. */
export function RoadNotice({ settings, governorate, locale, ordered = false, barSaysFor, bar, className }: {
  settings: PromiseSettings;
  governorate: string | null | undefined;
  locale: LocaleCode;
  /** The order is already placed: its day is not counted from now. */
  ordered?: boolean;
  /** The governorate the bar on top of this page already speaks to: not said twice. */
  barSaysFor?: string | null;
  /** Edge to edge, along the top of the page. */
  bar?: boolean;
  className?: string;
}) {
  const said = barSaysFor && governorate && resolveGovernorate(barSaysFor)?.code === resolveGovernorate(governorate)?.code;
  const notice = said ? null : roadNoticeFor(settings, governorate);
  const [shift, setShift] = useState<ArrivalShift | null>(null);
  useEffect(() => {
    setShift(ordered || !governorate ? null : arrivalShift(settings, governorate, new Date(), locale));
  }, [settings, governorate, locale, ordered]);
  if (!notice || !governorate) return null;
  const days = formatHours(notice.delay_days * 24, locale);
  return (
    <RoadNoticeFace
      where={governorateLabel(governorate, locale)}
      text={resolveI18n(notice.text_i18n, locale)}
      note={resolveI18n(WORDS.later, locale).replace("{days}", days)}
      shift={shift}
      locale={locale}
      bar={bar}
      className={className}
    />
  );
}

/** Every notice in force, for a place that speaks to all governorates. */
export function RoadNoticeList({ settings, locale, className }: { settings: PromiseSettings; locale: LocaleCode; className?: string }) {
  const notices: ActiveRoadNotice[] = settings?.road_now ?? [];
  if (notices.length === 0) return null;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {notices.map((n) => (
        <RoadNoticeFace
          key={n.id}
          where={n.governorates.map((g) => governorateLabel(g, locale)).join(locale === "en" ? ", " : "، ")}
          text={resolveI18n(n.text_i18n, locale)}
          note={resolveI18n(WORDS.until, locale)
            .replace("{days}", formatHours(n.delay_days * 24, locale))
            .replace("{date}", dayName(new Date(`${n.until}T12:00:00+03:00`), locale, true))}
          locale={locale}
        />
      ))}
    </div>
  );
}
