// =====================================================================
// Arrival day — «الوصول المتوقع» in the express receipt
// =====================================================================
// The day an order placed NOW should arrive: now + the delivery time the
// shop set (hours, by the one rule every delivery line follows:
// governorateDeliveryHours), read as a Baghdad calendar day. Nothing is
// claimed without a time the shop set.
//
// The day depends on the moment the shopper looks, never on when the page
// was rendered: product pages are cached, so a server-drawn date could be a
// day stale. `useArrivalDay` therefore resolves only after mount (null in
// server markup and the first client render, so hydration always matches).
// =====================================================================

import { useLayoutEffect, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { baghdadDay, dateText } from "../helpers/store-date";
import { xs } from "./text";

const DAY_MS = 86_400_000;

/** «باجر، الأربعاء 4 تشرين الثاني»: today/tomorrow named, then the date. */
export function formatArrivalDay(now: Date, etaHours: number, locale: LocaleCode): string {
  const at = new Date(now.getTime() + etaHours * 3_600_000);
  // The one comma is after today/tomorrow, not after the weekday too.
  const date = dateText(at, locale, "weekday and date").replace("،", "");
  const ahead = (baghdadDay(at).getTime() - baghdadDay(now).getTime()) / DAY_MS;
  if (ahead === 0) return xs("arrivalToday", locale, { date });
  if (ahead === 1) return xs("arrivalTomorrow", locale, { date });
  return date;
}

/** The arrival line for an ETA, after mount; null before or without one. */
export function useArrivalDay(etaHours: number | null, locale: LocaleCode): string | null {
  const [line, setLine] = useState<string | null>(null);
  // Drawn together with what it stands in: a line that comes a moment later
  // pushes the order button away from under the finger pressing it.
  useLayoutEffect(() => {
    setLine(etaHours !== null && etaHours > 0 ? formatArrivalDay(new Date(), etaHours, locale) : null);
  }, [etaHours, locale]);
  return line;
}
