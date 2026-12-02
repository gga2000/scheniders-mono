"use client";

import { useId, useMemo } from "react";
import { parseDeliverySchedule, type LocaleCode } from "@scheniders/shared";
import { DeliveryChips, useDeliveryOptions, useOpenDeliveryChoice } from "./helpers/delivery-chips.client";

/** «نستلم طلبات اليوم لحد الساعة 2». */
function cutoffLine(cutoff: string, locale: LocaleCode): string {
  const [hRaw, mRaw] = cutoff.split(":");
  const h = Number(hRaw) % 12 || 12;
  const m = Number(mRaw);
  const at = m === 0 ? String(h) : `${h}:${String(m).padStart(2, "0")}`;
  if (locale === "en") return `Orders for today until ${at} ${Number(hRaw) >= 12 ? "pm" : "am"}`;
  if (locale === "ku") return `داواکاری ئەمڕۆ تا کاتژمێر ${at}`;
  return `نستلم طلبات اليوم لحد الساعة ${at}`;
}

export function DeliveryWhenClient({
  tenantId,
  schedule,
  heading,
  showCutoff,
  locale,
}: {
  tenantId: string;
  schedule: unknown;
  heading: string;
  showCutoff: boolean;
  locale: LocaleCode;
}) {
  const headingId = useId();
  const options = useDeliveryOptions(schedule);
  const selected = useOpenDeliveryChoice(tenantId, options);
  const cutoff = useMemo(() => parseDeliverySchedule(schedule)?.cutoff ?? null, [schedule]);
  // Nothing before mount (the server cannot know "today"), and nothing when
  // every window in the days the schedule covers has closed.
  if (!options || options.length === 0) return null;
  const todayOpen = options.some((o) => o.offset === 0);
  return (
    <section data-delivery-when className="px-bk-md pt-bk-md">
      <div className="mx-auto max-w-3xl">
        {heading && (
          <h2 id={headingId} className="mb-bk-xs font-bk-display text-2xl font-black text-bk-ink text-balance">
            {heading}
          </h2>
        )}
        <DeliveryChips
          tenantId={tenantId}
          options={options}
          selected={selected}
          locale={locale}
          labelledBy={heading ? headingId : undefined}
        />
        {showCutoff && cutoff && todayOpen && (
          <p data-delivery-cutoff className="mt-bk-xs flex items-center gap-2 font-bk-body text-sm font-semibold text-bk-ink-soft">
            <span aria-hidden className="inline-block size-2 rounded-full bg-bk-success" />
            {cutoffLine(cutoff, locale)}
          </p>
        )}
      </div>
    </section>
  );
}
