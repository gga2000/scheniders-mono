// =====================================================================
// Road notice — a late road, for the governorates it touches, until a day
// =====================================================================
// A pilgrimage, rain or a closed road makes one governorate late for a few
// days. The merchant names the governorates, writes the reason, says how
// many days later and the last day. While it runs, every delivery time the
// store says for those governorates moves by that many days
// (service-promises), and the shopper there reads why. After the last day
// (Baghdad) it is gone by itself: a notice without a last day never runs.
//
// The clock is read in one place, `withRoadNow`. Everything after it works
// from the notices already found to be in force (`road_now`), so a server
// render and the browser taking it over always say the same thing.
// =====================================================================

import { baghdadDate } from "./booking";
import { IRAQ_GOVERNORATES, resolveGovernorate, type GovernorateCode } from "./governorates";
import type { ActiveRoadNotice, I18nString, StoreCommerceConfig, StoreRoadNotice } from "./types/store-config-v2";

export const MAX_ROAD_DELAY_DAYS = 14;
export const MAX_ROAD_NOTICES = 6;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Said when the shop wrote no reason of its own. */
export const ROAD_NOTICE_TEXT: I18nString = {
  ar: "التوصيل يتأخر هالأيام",
  en: "Delivery is slower these days",
  ku: "ئەم ڕۆژانە گەیاندن دوادەکەوێت",
};

/** incomplete: no governorate, no delay or no last day, so it never runs. */
export type RoadNoticeState = "off" | "incomplete" | "scheduled" | "live" | "ended";

function isDay(value: unknown): value is string {
  return typeof value === "string" && DATE_RE.test(value);
}

function codesOf(notice: StoreRoadNotice): GovernorateCode[] {
  if (!Array.isArray(notice.governorates)) return [];
  const wanted = new Set(notice.governorates);
  return IRAQ_GOVERNORATES.filter((g) => wanted.has(g.code)).map((g) => g.code);
}

function isDelay(days: unknown): days is number {
  return typeof days === "number" && Number.isInteger(days) && days >= 1 && days <= MAX_ROAD_DELAY_DAYS;
}

export function roadNoticeState(notice: StoreRoadNotice, now: Date): RoadNoticeState {
  if (codesOf(notice).length === 0 || !isDelay(notice.delay_days) || !isDay(notice.until)) return "incomplete";
  if (notice.from !== undefined && (!isDay(notice.from) || notice.from > notice.until)) return "incomplete";
  const today = baghdadDate(now.getTime());
  if (today > notice.until) return "ended";
  if (notice.enabled === false) return "off";
  return notice.from !== undefined && today < notice.from ? "scheduled" : "live";
}

/** The notices in force at `now`, checked. */
export function activeRoadNotices(notices: unknown, now: Date): ActiveRoadNotice[] {
  if (!Array.isArray(notices)) return [];
  return (notices.slice(0, MAX_ROAD_NOTICES) as (StoreRoadNotice | null)[]).flatMap((n) => {
    if (typeof n !== "object" || n === null || roadNoticeState(n, now) !== "live") return [];
    const own = Object.fromEntries(
      Object.entries(n.text_i18n ?? {}).filter(([, text]) => typeof text === "string" && text.trim() !== ""),
    ) as I18nString;
    return [
      {
        id: String(n.id),
        governorates: codesOf(n),
        text_i18n: Object.keys(own).length > 0 ? own : ROAD_NOTICE_TEXT,
        delay_days: n.delay_days,
        until: n.until ?? "",
      },
    ];
  });
}

/**
 * The commerce settings as the store reads them at `now`: the notices in
 * force in `road_now`, and none of the others, so a notice planned for next
 * week never reaches a shopper's browser.
 */
export function withRoadNow<T extends Pick<StoreCommerceConfig, "road_notices" | "road_now">>(
  commerce: T | null | undefined,
  now: Date,
): T | undefined {
  if (!commerce) return undefined;
  if (commerce.road_notices === undefined && commerce.road_now === undefined) return commerce;
  const { road_notices, road_now: _stale, ...rest } = commerce;
  const active = activeRoadNotices(road_notices, now);
  return (active.length > 0 ? { ...rest, road_now: active } : rest) as T;
}

type RoadSettings = Pick<StoreCommerceConfig, "road_now"> | null | undefined;

/** The notice a shopper in this governorate reads; with two, the later one. */
export function roadNoticeFor(settings: RoadSettings, governorate: string | null | undefined): ActiveRoadNotice | null {
  const code = governorate ? resolveGovernorate(governorate)?.code : undefined;
  if (!code) return null;
  let found: ActiveRoadNotice | null = null;
  for (const n of settings?.road_now ?? []) {
    if (n.governorates.includes(code) && (!found || n.delay_days > found.delay_days)) found = n;
  }
  return found;
}

/** Days a notice in force adds in this governorate; 0 without one. */
export function roadDelayDays(settings: RoadSettings, code: GovernorateCode): number {
  return roadNoticeFor(settings, code)?.delay_days ?? 0;
}
