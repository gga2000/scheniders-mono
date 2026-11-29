// =====================================================================
// Kids (T9): the child's age, sizes from age, and gift wrap.
// =====================================================================
// A kids' store asks one thing first: how old is the child? Each product
// carries the merchant's own age range (products.age_min_years /
// age_max_years); the age picker hides what does not fit. Clothes and
// shoes can suggest a size from the merchant's own size chart, which shows
// nothing until the merchant has reviewed it. The shopper always picks the
// size; the order keeps the size they picked.
//
// Gift wrap is a per-line extra the merchant prices. The server adds it to
// the line's unit price, so every total, the courier's amount to collect
// and the merchant's order page agree without a new money column.
// =====================================================================

import type { LocaleCode } from "./types/store-config-v2";

/** The oldest age a product range or the picker may name. */
export const KIDS_AGE_LIMIT = 18;

export interface AgeRange {
  min: number;
  max: number;
}

function wholeAge(v: unknown): number | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= KIDS_AGE_LIMIT ? n : null;
}

/** A product's age range, or null when the merchant gave none (or a broken one). */
export function ageRangeOf(p: { age_min_years?: unknown; age_max_years?: unknown }): AgeRange | null {
  const min = wholeAge(p.age_min_years);
  const max = wholeAge(p.age_max_years);
  if (min === null || max === null || min > max) return null;
  return { min, max };
}

/**
 * Whether a product shows for the chosen age. With no age chosen everything
 * shows. Once an age is chosen, only products whose range includes it show:
 * a product without a range makes no claim about who it suits, so it is
 * not counted as fitting.
 */
export function fitsAge(range: AgeRange | null, age: number | null): boolean {
  if (age === null) return true;
  return range !== null && age >= range.min && age <= range.max;
}

/** "سنتين", "5 سنين", "11 سنة": an age as a phrase, number separate. */
export function ageWord(age: number, locale: LocaleCode): string {
  if (locale === "en") return age === 0 ? "under 1" : age === 1 ? "1 year" : `${age} years`;
  if (locale === "ku") return age === 0 ? "کەمتر لە ساڵێک" : `${age} ساڵ`;
  if (age === 0) return "أقل من سنة";
  if (age === 1) return "سنة";
  if (age === 2) return "سنتين";
  return age <= 10 ? `${age} سنين` : `${age} سنة`;
}

/** The unit after a range's numbers: «2–8 سنين». */
export function ageUnit(range: AgeRange, locale: LocaleCode): string {
  if (locale === "en") return "years";
  if (locale === "ku") return "ساڵ";
  return range.max <= 10 ? "سنين" : "سنة";
}

/* ─────────────────────────────────────────────────────────────────── */
/* Size charts                                                          */
/* ─────────────────────────────────────────────────────────────────── */

export const SIZE_CHART_KINDS = ["shoes", "clothes"] as const;
export type SizeChartKind = (typeof SIZE_CHART_KINDS)[number];

export interface SizeChartRow {
  /** Whole years. */
  age: number;
  /** The size label exactly as the merchant names it on the product. */
  size: string;
}

export interface SizeChart {
  kind: SizeChartKind;
  rows: SizeChartRow[];
}

/** commerce.size_charts: shows nothing until `reviewed` is on. */
export interface StoreSizeChartsConfig {
  reviewed?: boolean;
  charts?: SizeChart[];
}

/** The charts a store may suggest from: reviewed, with clean rows, sorted by age. */
export function activeSizeCharts(cfg: StoreSizeChartsConfig | null | undefined): SizeChart[] {
  if (!cfg || cfg.reviewed !== true || !Array.isArray(cfg.charts)) return [];
  const out: SizeChart[] = [];
  for (const c of cfg.charts) {
    if (!c || !(SIZE_CHART_KINDS as readonly string[]).includes(c.kind) || !Array.isArray(c.rows)) continue;
    const byAge = new Map<number, string>();
    for (const r of c.rows) {
      const age = wholeAge(r?.age);
      const size = typeof r?.size === "string" ? r.size.trim() : "";
      if (age !== null && size) byAge.set(age, size);
    }
    const rows = [...byAge.entries()].sort((a, b) => a[0] - b[0]).map(([age, size]) => ({ age, size }));
    if (rows.length > 0) out.push({ kind: c.kind, rows });
  }
  return out;
}

const norm = (s: string) => s.trim().toLowerCase();

export interface SizeSuggestion {
  size: string;
  kind: SizeChartKind;
}

/**
 * The size the store's chart gives for this age, among the sizes the product
 * is really sold in. The chart that names most of the product's sizes is
 * the product's chart (shoe numbers, or clothing ages). An age between two
 * rows takes the row below it; an age outside the chart's rows gets no
 * suggestion, because guessing past the chart would mislead.
 */
export function suggestSize(age: number | null, charts: SizeChart[], offered: string[]): SizeSuggestion | null {
  if (age === null || offered.length === 0) return null;
  const offeredByKey = new Map(offered.map((s) => [norm(s), s]));
  let best: { chart: SizeChart; overlap: number } | null = null;
  for (const chart of charts) {
    const overlap = new Set(chart.rows.map((r) => norm(r.size)).filter((k) => offeredByKey.has(k))).size;
    if (overlap > 0 && (!best || overlap > best.overlap)) best = { chart, overlap };
  }
  if (!best) return null;
  const rows = best.chart.rows;
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last || age < first.age || age > last.age) return null;
  let row = first;
  for (const r of rows) if (r.age <= age) row = r;
  const size = offeredByKey.get(norm(row.size));
  return size ? { size, kind: best.chart.kind } : null;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Gift wrap                                                            */
/* ─────────────────────────────────────────────────────────────────── */

/** commerce.gift_wrap: off unless the merchant turns it on and prices it. */
export interface StoreGiftWrapConfig {
  enabled?: boolean;
  /** Per unit, IQD. 0 is a free wrap. */
  price_iqd?: number;
}

/** Highest wrap price the store builder accepts. */
export const GIFT_WRAP_MAX_IQD = 100_000;

/** The wrap price per unit, or null when the store does not wrap. */
export function giftWrapPrice(cfg: StoreGiftWrapConfig | null | undefined): number | null {
  if (!cfg || cfg.enabled !== true) return null;
  const p = cfg.price_iqd ?? 0;
  return Number.isInteger(p) && p >= 0 && p <= GIFT_WRAP_MAX_IQD ? p : null;
}

/** The cart line key of a wrapped line: the same product wrapped and not
 *  wrapped are two lines. */
export const GIFT_WRAP_LINE_KEY = "wrap";
