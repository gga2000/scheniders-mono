// =====================================================================
// A piece's size, as a shopper reads it
// =====================================================================
// Shoppers read a piece from its front: how wide it is, how deep, how tall.
// The product editor writes it that way in products.dimensions_json
// ({ width_cm, depth_cm, height_cm }), and a size option can carry its own
// under the same names (product_options.values_metadata).
//
// Also the made-to-order line («تنصنع خلال 10 إلى 14 يوم»), shown only
// from the merchant's own days.
// =====================================================================

import type { LocaleCode } from "./types/store-config-v2";

/** The three sides as written on a product: any of them may be missing. */
export interface WrittenSize {
  /** Across the front, cm. */
  width_cm: number | null;
  /** Front to back, cm. */
  depth_cm: number | null;
  /** Floor to top, cm. */
  height_cm: number | null;
}

/** A size the store can show: it has at least its width. */
export interface PieceSize extends WrittenSize {
  width_cm: number;
}

/** A size in cm, or null: a positive, finite number up to 20 m. */
function cm(raw: unknown): number | null {
  const n = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  return typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 2000 ? Math.round(n * 10) / 10 : null;
}

const isObject = (raw: unknown): raw is Record<string, unknown> => typeof raw === "object" && raw !== null && !Array.isArray(raw);

const sides = (o: Record<string, unknown>): WrittenSize => ({ width_cm: cm(o.width_cm), depth_cm: cm(o.depth_cm), height_cm: cm(o.height_cm) });

/**
 * products.dimensions_json, side by side. Products saved before the editor
 * asked for the front hold { length, width, height } without saying which one
 * it is: there the longer of length and width is the front, the way a sofa is
 * photographed.
 */
export function readDimensions(raw: unknown): WrittenSize {
  const o = isObject(raw) ? raw : {};
  if ("width_cm" in o || "depth_cm" in o || "height_cm" in o) return sides(o);
  const a = cm(o.width);
  const b = cm(o.length);
  const height_cm = cm(o.height);
  if (a === null || b === null) return { width_cm: a ?? b, depth_cm: null, height_cm };
  return { width_cm: Math.max(a, b), depth_cm: Math.min(a, b), height_cm };
}

/** What products.dimensions_json keeps of a size; null when nothing is written. */
export function writeDimensions(size: WrittenSize): WrittenSize | null {
  const kept = sides({ ...size });
  return kept.width_cm === null && kept.depth_cm === null && kept.height_cm === null ? null : kept;
}

const withWidth = ({ width_cm, ...rest }: WrittenSize): PieceSize | null => (width_cm === null ? null : { width_cm, ...rest });

/** products.dimensions_json → the piece seen from the front. Null without a width. */
export function pieceSizeFromDimensions(raw: unknown): PieceSize | null {
  return withWidth(readDimensions(raw));
}

/** A size option value's own size (values_metadata), or null without a width. */
export function pieceSizeFromMeta(raw: unknown): PieceSize | null {
  return isObject(raw) ? withWidth(sides(raw)) : null;
}

/** Western digits in every locale, like prices. */
function num(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

/** «230 × 96 سم», width then depth; the height joins only when there is no depth. */
export function pieceSizeLine(size: PieceSize, locale: LocaleCode): string {
  const second = size.depth_cm ?? size.height_cm;
  const nums = second === null ? num(size.width_cm) : `${num(size.width_cm)} × ${num(second)}`;
  const unit = locale === "en" ? "cm" : "سم";
  return `${nums} ${unit}`;
}

const SIDE_NAMES: Record<LocaleCode, readonly [width: string, depth: string, height: string]> = {
  ar: ["عرض", "عمق", "ارتفاع"],
  en: ["W", "D", "H"],
  ku: ["پانی", "قووڵی", "بەرزی"],
};

/** «عرض 60 × عمق 68 × ارتفاع 180 سم»: each side by its name; null when nothing is written. */
export function pieceSizeNamed(size: WrittenSize, locale: LocaleCode): string | null {
  const names = SIDE_NAMES[locale] ?? SIDE_NAMES.ar;
  const said = [size.width_cm, size.depth_cm, size.height_cm].flatMap((n, i) => (n === null ? [] : [`${names[i]} ${num(n)}`]));
  return said.length > 0 ? `${said.join(" × ")} ${locale === "en" ? "cm" : "سم"}` : null;
}

/** Arabic counted noun for days: يوم واحد، يومين، 3–10 أيام، 11+ يوم. */
function daysAr(n: number): string {
  if (n === 1) return "يوم واحد";
  if (n === 2) return "يومين";
  return n <= 10 ? `${n} أيام` : `${n} يوم`;
}

/**
 * The making time, from the merchant's own days, or null when the piece is
 * not made to order or the days are missing or out of order.
 */
export function leadTimeLine(
  p: { made_to_order?: boolean | null; lead_days_min?: number | null; lead_days_max?: number | null },
  locale: LocaleCode,
): string | null {
  if (!p.made_to_order) return null;
  const lo = p.lead_days_min ?? null;
  const hi = p.lead_days_max ?? lo;
  if (lo === null || hi === null || lo < 1 || hi < lo) return null;
  if (locale === "en") return lo === hi ? `Made in ${lo} day${lo === 1 ? "" : "s"}` : `Made in ${lo}–${hi} days`;
  if (locale === "ku") return lo === hi ? `لە ${lo} ڕۆژدا دروست دەکرێت` : `لە ${lo} تا ${hi} ڕۆژدا دروست دەکرێت`;
  if (lo === hi) return `تنصنع خلال ${daysAr(lo)}`;
  // The noun agrees with the last number: «10 إلى 14 يوم», «3 إلى 5 أيام».
  const noun = hi <= 10 ? "أيام" : "يوم";
  return `تنصنع خلال ${lo} إلى ${hi} ${noun}`;
}
