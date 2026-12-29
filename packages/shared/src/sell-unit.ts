// =====================================================================
// SELL BY KILO, METRE OR LITRE (many-item board, idea 18)
// =====================================================================
// A product can be sold by an amount instead of by the piece. The shop
// picks the unit and the smallest amount it sells («أصغر كمية»): 250 g
// of nuts, 0.5 m of cloth. Every count in the system stays a whole
// number of those smallest amounts ("steps"): stock, reservations,
// order lines, returns, the ledger. products.price is the price of one
// step. Only what people read and type is turned into kilos or metres
// here, so no stock or money maths changes.
//
// An order line keeps its own copy (items[].unit, items[].unit_step),
// so an old order still reads right after the product changes.
// =====================================================================

import type { LocaleCode } from "./types/store-config-v2";

export const SELL_UNITS = ["kg", "m", "l"] as const;
export type SellUnit = (typeof SELL_UNITS)[number];

/** The smallest amounts a shop can sell, in its unit. */
export const UNIT_STEPS = [0.1, 0.25, 0.5, 1] as const;

export interface UnitLine {
  unit?: string | null;
  unit_step?: number | string | null;
}

export interface SoldBy {
  unit: SellUnit;
  step: number;
}

export function isSellUnit(raw: unknown): raw is SellUnit {
  return typeof raw === "string" && (SELL_UNITS as readonly string[]).includes(raw);
}

/** What a product or line is sold by; null = by the piece. */
export function soldBy(line: UnitLine | null | undefined): SoldBy | null {
  if (!line || !isSellUnit(line.unit)) return null;
  const step = Number(line.unit_step);
  if (!Number.isFinite(step) || step <= 0 || step > 1) return null;
  return { unit: line.unit, step };
}

/** What a PRODUCT is sold by (its columns are sell_unit / unit_step); null = by the piece. */
export function productSoldBy(product: { sell_unit?: string | null; unit_step?: number | string | null } | null | undefined): SoldBy | null {
  return product ? soldBy({ unit: product.sell_unit, unit_step: product.unit_step }) : null;
}

/** Whole steps → the amount in the unit, without float noise (3 × 0.1 = 0.3). */
export function amountOf(steps: number, step: number): number {
  return Math.round(steps * step * 1000) / 1000;
}

/** An amount in the unit → whole steps (rounded to the nearest step). */
export function stepsFor(amount: number, step: number): number {
  return Math.max(0, Math.round(amount / step));
}

/** products.price (one step) → the price of one kilo, metre or litre. */
export function pricePerUnit(stepPrice: number, step: number): number {
  return Math.round(stepPrice / step);
}

/** The price of one unit → products.price (one step), whole dinars. */
export function priceForStep(unitPrice: number, step: number): number {
  return Math.round(unitPrice * step);
}

/** Each unit's word, then the word of its small part: a gram, a centimetre, a millilitre. */
const NAMES: Record<SellUnit, Record<LocaleCode, readonly [whole: string, small: string]>> = {
  kg: { ar: ["كغم", "غم"], en: ["kg", "g"], ku: ["کگم", "گم"] },
  m: { ar: ["متر", "سم"], en: ["m", "cm"], ku: ["مەتر", "سم"] },
  l: { ar: ["لتر", "مل"], en: ["L", "ml"], ku: ["لیتر", "مل"] },
};

/** Unit word: «كغم», «متر», «لتر». */
export function unitName(unit: SellUnit, lang: LocaleCode = "ar"): string {
  return NAMES[unit][lang][0];
}

/**
 * An amount as people say it: under one unit in grams, centimetres or
 * millilitres («750 غم», «50 سم»), else in the unit («1.5 كغم», «2 متر»).
 */
export function formatAmount(amount: number, unit: SellUnit, lang: LocaleCode = "ar"): string {
  const [whole, small] = NAMES[unit][lang];
  if (amount > 0 && amount < 1) return `${Math.round(amount * 1000) / (unit === "m" ? 10 : 1)} ${small}`;
  return `${Math.round(amount * 1000) / 1000} ${whole}`;
}

/**
 * The quantity text of an order line: «×3» for pieces, «1.5 كغم» for a
 * line sold by an amount.
 */
export function lineQuantityText(line: UnitLine & { quantity: number }, lang: LocaleCode = "ar"): string {
  const by = soldBy(line);
  if (!by) return `×${line.quantity}`;
  return formatAmount(amountOf(line.quantity, by.step), by.unit, lang);
}

/**
 * The store's quantity box: «3» for pieces, «750 غم» for a product sold by
 * the kilo (the box still counts whole steps underneath).
 */
export function qtyLabel(product: { sell_unit?: string | null; unit_step?: number | null }, qty: number, locale: LocaleCode): string {
  const by = productSoldBy(product);
  return by ? formatAmount(amountOf(qty, by.step), by.unit, locale) : String(qty);
}

const PER: Record<LocaleCode, string> = { ar: "لكل {amount}", en: "per {amount}", ku: "بۆ هەر {amount}" };

/** «لكل 250 غم» under a store price of a product sold by an amount; null for pieces. */
export function perStepLabel(product: { sell_unit?: string | null; unit_step?: number | null }, locale: LocaleCode): string | null {
  const by = productSoldBy(product);
  return by ? PER[locale].replace("{amount}", formatAmount(by.step, by.unit, locale)) : null;
}
