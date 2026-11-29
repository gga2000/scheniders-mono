"use client";

// =====================================================================
// delivery-choice — the day and window the shopper picked
// =====================================================================
// The delivery chips (delivery_when on the home page, and the same chips
// inside the checkout form) are separate sections; this store is the wire
// between them, so a choice made at the top of the menu is the one the
// order is sent with. It lives for the browser tab (sessionStorage): a
// shopper who comes back tomorrow chooses again, because "today" moved.
//
// The choice carries the store's id, so a second store on the same host
// never inherits it. It is only ever a request: the checkout server checks
// it against the store's schedule again and refuses one that has closed.
// =====================================================================

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ContactWeekday, DeliveryOption, LocaleCode } from "@scheniders/shared";

export interface DeliveryChoice {
  tenant_id: string;
  date: string;
  window_id: string;
}

interface DeliveryChoiceState {
  choice: DeliveryChoice | null;
  choose: (choice: DeliveryChoice) => void;
  clear: () => void;
}

export const useDeliveryChoice = create<DeliveryChoiceState>()(
  persist(
    (set) => ({
      choice: null,
      choose: (choice) => set({ choice }),
      clear: () => set({ choice: null }),
    }),
    {
      name: "fermi-delivery-choice",
      storage: createJSONStorage(() => sessionStorage),
      // Server and first client render agree (no choice); the chips load the
      // saved one after mount.
      skipHydration: true,
    },
  ),
);

/** The saved choice for this store, or null. */
export function choiceFor(choice: DeliveryChoice | null, tenantId: string): DeliveryChoice | null {
  return choice && choice.tenant_id === tenantId ? choice : null;
}

const WEEKDAY: Record<ContactWeekday, { ar: string; en: string; ku: string }> = {
  sun: { ar: "الأحد", en: "Sunday", ku: "یەکشەممە" },
  mon: { ar: "الاثنين", en: "Monday", ku: "دووشەممە" },
  tue: { ar: "الثلاثاء", en: "Tuesday", ku: "سێشەممە" },
  wed: { ar: "الأربعاء", en: "Wednesday", ku: "چوارشەممە" },
  thu: { ar: "الخميس", en: "Thursday", ku: "پێنجشەممە" },
  fri: { ar: "الجمعة", en: "Friday", ku: "هەینی" },
  sat: { ar: "السبت", en: "Saturday", ku: "شەممە" },
};

const TODAY = { ar: "اليوم", en: "Today", ku: "ئەمڕۆ" };
const TOMORROW = { ar: "باچر", en: "Tomorrow", ku: "سبەی" };

type Period = "morning" | "noon" | "evening";
const PERIOD: Record<Period, { ar: string; ku: string }> = {
  morning: { ar: "الصبح", ku: "بەیانی" },
  noon: { ar: "الظهر", ku: "نیوەڕۆ" },
  evening: { ar: "المسا", ku: "ئێوارە" },
};

function pick(s: { ar: string; en: string; ku: string }, locale: LocaleCode): string {
  return locale === "en" ? s.en : locale === "ku" ? s.ku : s.ar;
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

/** "5", "5:30" on a 12-hour clock. */
function clock12(hhmm: string): string {
  const total = minutesOf(hhmm);
  const h = Math.floor(total / 60) % 12 || 12;
  const m = total % 60;
  return m === 0 ? String(h) : `${h}:${String(m).padStart(2, "0")}`;
}

/** The part of the day a window ends in, which is how people say it. */
function periodOf(hhmm: string): Period {
  const m = minutesOf(hhmm);
  if (m <= 12 * 60) return "morning";
  if (m <= 15 * 60) return "noon";
  return "evening";
}

/** «اليوم» / «باچر» / «الخميس». */
export function deliveryDayLabel(option: Pick<DeliveryOption, "offset" | "weekday">, locale: LocaleCode): string {
  if (option.offset === 0) return pick(TODAY, locale);
  if (option.offset === 1) return pick(TOMORROW, locale);
  return pick(WEEKDAY[option.weekday], locale);
}

/** «5 إلى 8 المسا» / "5–8 pm". */
export function deliveryTimeLabel(option: Pick<DeliveryOption, "from" | "to">, locale: LocaleCode): string {
  const from = clock12(option.from);
  const to = clock12(option.to);
  if (locale === "en") {
    const fromPm = minutesOf(option.from) >= 12 * 60;
    const toPm = minutesOf(option.to) >= 12 * 60;
    return fromPm === toPm ? `${from}–${to} ${toPm ? "pm" : "am"}` : `${from} am–${to} pm`;
  }
  const period = PERIOD[periodOf(option.to)];
  return locale === "ku" ? `${from} بۆ ${to} ${period.ku}` : `${from} إلى ${to} ${period.ar}`;
}
