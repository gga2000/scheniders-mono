// =====================================================================
// A piece's size, as a shopper reads it (Showroom template, T5)
// =====================================================================
// Furniture and other big pieces carry their outer size in
// products.dimensions_json ({ length, width, height } in cm, the same
// fields the product editor's "Shipping and dimensions" block writes), and
// a size option can carry its own (product_options.values_metadata:
// { width_cm, depth_cm, height_cm }). Shoppers read a piece from its front:
// how wide it is, how deep, how tall. A piece is photographed along its
// long side, so the longer of length and width is the width across the
// front and the shorter one its depth.
//
// Also the made-to-order line («تنصنع خلال 10 إلى 14 يوم»), shown only
// from the merchant's own days.
// =====================================================================

import type { LocaleCode } from "./types/store-config-v2";

export interface PieceSize {
  /** Across the front, cm. */
  width_cm: number;
  /** Front to back, cm; null when not given. */
  depth_cm: number | null;
  /** Floor to top, cm; null when not given. */
  height_cm: number | null;
}

/** A size in cm, or null: a positive, finite number up to 20 m. */
function cm(raw: unknown): number | null {
  const n = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  return typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 2000 ? Math.round(n * 10) / 10 : null;
}

/** products.dimensions_json → the piece seen from the front. Null without a width. */
export function pieceSizeFromDimensions(raw: unknown): PieceSize | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const a = cm(o.width);
  const b = cm(o.length);
  const across = a !== null && b !== null ? Math.max(a, b) : (a ?? b);
  if (across === null) return null;
  const depth = a !== null && b !== null ? Math.min(a, b) : null;
  return { width_cm: across, depth_cm: depth, height_cm: cm(o.height) };
}

/** A size option value's own size (values_metadata), or null without a width. */
export function pieceSizeFromMeta(raw: unknown): PieceSize | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const width = cm(o.width_cm);
  if (width === null) return null;
  return { width_cm: width, depth_cm: cm(o.depth_cm), height_cm: cm(o.height_cm) };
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
