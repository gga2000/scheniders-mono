// From a weight to a size, and which of the shop's pieces come in it. The
// table is the merchant's: shops cut differently, so each size only says up
// to which weight it is worn.

import type { Product } from "../../../types";
import { productAxes } from "../../../helpers/variant-axes";

export interface SizeUpTo {
  size: string;
  up_to_kg: number;
}

export const LIGHTEST = 40;
export const HEAVIEST = 130;

const NAMES: readonly [RegExp, string][] = [
  [/^(?:x{1,2}s|ا?كس سمول)$/i, "XS"],
  [/^(?:s|small|سمول|صغير)$/i, "S"],
  [/^(?:m|medium|ميديم|مديم|وسط)$/i, "M"],
  [/^(?:l|large|لارج|كبير)$/i, "L"],
  [/^(?:xl|x-?large|ا?كس لارج)$/i, "XL"],
];

/** One spelling for a size: XXL is 2XL, «لارج» is L. */
export function plainSize(label: string): string {
  const t = label.trim();
  const xs = /^(x{2,5})l$/i.exec(t);
  if (xs) return `${xs[1].length}XL`;
  const n = /^([2-6])\s*x\s*l$/i.exec(t);
  if (n) return `${n[1]}XL`;
  return NAMES.find(([re]) => re.test(t))?.[1] ?? t.toUpperCase();
}

const byWeight = (table: readonly SizeUpTo[]) => [...table].sort((a, b) => a.up_to_kg - b.up_to_kg);

/** The size worn at this weight; the largest one for whoever is over it. */
export function sizeFor(kg: number, table: readonly SizeUpTo[]): string {
  const rows = byWeight(table);
  return (rows.find((r) => kg <= r.up_to_kg) ?? rows[rows.length - 1]).size;
}

/** A weight this size is made for: the middle of its share of the scale. */
export function weightFor(size: string, table: readonly SizeUpTo[]): number | null {
  const rows = byWeight(table);
  const i = rows.findIndex((r) => plainSize(r.size) === plainSize(size));
  if (i < 0) return null;
  const from = i > 0 ? rows[i - 1].up_to_kg : rows[i].up_to_kg - 12;
  return Math.round(Math.min(HEAVIEST, Math.max(LIGHTEST, (from + rows[i].up_to_kg) / 2)));
}

/** The table's sizes this product comes in, each with whether it is there now. */
export function sizesOf(product: Product, table: readonly SizeUpTo[]): { size: string; available: boolean }[] {
  const own = productAxes(product).size?.values ?? [];
  return table.flatMap((r) => {
    const mine = own.filter((v) => plainSize(v.label) === plainSize(r.size));
    return mine.length > 0 ? [{ size: r.size, available: mine.some((v) => v.available) }] : [];
  });
}
