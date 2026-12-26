// From hand spans to a child's size, and which of the shop's pieces come in
// it. A span is about twenty centimetres. The table is the merchant's: each
// size says up to which height it is worn. Shops write children's sizes by
// age («3-4», «سنتين», «6-9M») or by height («104»), and both are read.

import type { Product } from "../../../types";
import { productAxes } from "../../../helpers/variant-axes";

export interface SizeUpTo {
  size: string;
  up_to_cm: number;
}

export const SPAN = 20;
/** The shortest and the tallest child measured, in spans. */
export const FEWEST = 2.5;
export const MOST = 8;

export const spansIn = (cm: number): number => Math.min(MOST, Math.max(FEWEST, Math.round((cm / SPAN) * 2) / 2));

const western = (text: string) => text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const MONTHS = /m\b|mo|شهر|اشهر|أشهر|شهور|مانگ/i;
const ONE = /^(?:سنة|سنه|عام)$/;
const TWO = /^(?:سنتين|سنتان|عامين)$/;

/** The ages a size is for, in years; null for a height, a letter or a shoe. */
export function agesOf(label: string): [from: number, to: number] | null {
  const t = western(label).trim();
  if (ONE.test(t)) return [1, 1];
  if (TWO.test(t)) return [2, 2];
  const found = /^\D{0,8}(\d{1,2})(?:\s*(?:[-–/]|الى|إلى|to)\s*(\d{1,2}))?(.*)$/i.exec(t);
  if (!found) return null;
  const from = Number(found[1]);
  const to = Number(found[2] ?? found[1]);
  if (MONTHS.test(found[3])) return to <= 36 && from <= to ? [from / 12, to / 12] : null;
  return to <= 16 && from <= to ? [from, to] : null;
}

/** The height a size is for: 104, 110, 116… */
export function heightOf(label: string): number | null {
  const found = /^(\d{2,3})\s*(?:cm|سم)?$/i.exec(western(label).trim());
  const cm = Number(found?.[1]);
  return cm >= 50 && cm <= 176 ? cm : null;
}

const byHeight = (table: readonly SizeUpTo[]) => [...table].sort((a, b) => a.up_to_cm - b.up_to_cm);

/** The size worn at this height; the largest one for whoever is over it. */
export function sizeFor(cm: number, table: readonly SizeUpTo[]): string {
  const rows = byHeight(table);
  return (rows.find((r) => cm <= r.up_to_cm) ?? rows[rows.length - 1]).size;
}

/** Whether a size as the shop writes it is this row of the table. */
function same(label: string, row: SizeUpTo, over: number): boolean {
  if (label.trim().toLowerCase() === row.size.trim().toLowerCase()) return true;
  const cm = heightOf(label);
  if (cm !== null) return cm > over && cm <= row.up_to_cm + 2;
  const [mine, its] = [agesOf(label), agesOf(row.size)];
  return mine !== null && its !== null && mine[0] <= its[1] && mine[1] >= its[0];
}

/** The table's sizes this product comes in, each with whether it is there now. */
export function sizesOf(product: Product, table: readonly SizeUpTo[]): { size: string; available: boolean }[] {
  const own = productAxes(product).size?.values ?? [];
  return byHeight(table).flatMap((row, i, rows) => {
    const mine = own.filter((v) => same(v.label, row, rows[i - 1]?.up_to_cm ?? 0));
    return mine.length > 0 ? [{ size: row.size, available: mine.some((v) => v.available) }] : [];
  });
}
