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

import { useEffect, useState } from "react";
import { formatHours, resolveI18n, type ActiveRoadNotice, type I18nString, type LocaleCode } from "@scheniders/shared";
import { governorateLabel, resolveGovernorate } from "@scheniders/shared/governorates";
import { roadNoticeFor } from "@scheniders/shared/road-notice";
import { governorateDeliveryHours, type PromiseSettings } from "@scheniders/shared/service-promises";
import { MaterialIcon } from "./primitives";
import { readingRowClass, readingTextClass } from "./reading";
import { cn } from "./utils";

const WORDS = {
  instead: { ar: "يوصلك {late} بدل {usual}", en: "Arrives {late} instead of {usual}", ku: "لە {late} دەگات لەبری {usual}" },
  later: { ar: "يتأخر {days} عن الوقت المعتاد", en: "{days} later than usual", ku: "{days} درەنگتر لە ئاسایی" },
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

/** «يوصلك الأحد بدل الجمعة»: both days for an order placed at `now`. */
export function arrivalShift(settings: PromiseSettings, governorate: string, now: Date, locale: LocaleCode): string | null {
  const code = resolveGovernorate(governorate)?.code;
  if (!settings || !code) return null;
  const late = governorateDeliveryHours(settings, code);
  const usual = governorateDeliveryHours({ ...settings, road_now: undefined }, code);
  if (late === null || usual === null || late <= usual) return null;
  const day = (hours: number) => dayName(new Date(now.getTime() + hours * 3_600_000), locale, late >= 7 * 24);
  return resolveI18n(WORDS.instead, locale).replace("{late}", day(late)).replace("{usual}", day(usual));
}

function Notice({ where, text, note, locale, bar, className }: {
  where: string;
  text: string;
  note: string;
  locale: LocaleCode;
  bar?: boolean;
  className?: string;
}) {
  return (
    <div
      role="note"
      data-road-notice=""
      className={cn(
        "flex items-start gap-2.5 bg-amber-100 px-4 py-3 text-amber-950",
        !bar && "rounded-bk-input",
        readingRowClass(locale),
        className,
      )}
    >
      <MaterialIcon name="local_shipping" className="mt-0.5 shrink-0 text-xl" />
      <div className={cn("min-w-0 flex-1 font-bk-body", readingTextClass(locale))}>
        <p className={cn("text-pretty text-sm font-bold leading-snug", readingTextClass(locale))}>
          {where}: {text}
        </p>
        <p className={cn("mt-0.5 text-[13px] leading-snug", readingTextClass(locale))}>{note}</p>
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
  const [shift, setShift] = useState<string | null>(null);
  useEffect(() => {
    setShift(ordered || !governorate ? null : arrivalShift(settings, governorate, new Date(), locale));
  }, [settings, governorate, locale, ordered]);
  if (!notice || !governorate) return null;
  const days = formatHours(notice.delay_days * 24, locale);
  return (
    <Notice
      where={governorateLabel(governorate, locale)}
      text={resolveI18n(notice.text_i18n, locale)}
      note={shift ?? resolveI18n(WORDS.later, locale).replace("{days}", days)}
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
        <Notice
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
