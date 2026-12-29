// Which abaya length a woman of a given height wears, and which of the shop's
// pieces come in it. The table is the merchant's: shops cut differently. Pure,
// and read on the server only.

import { toLatinDigits } from "@scheniders/shared";
import type { Product } from "../../../types";
import { productAxes } from "../../../helpers/variant-axes";
import { plainSize } from "../../t7/qamsala/sizes";

export interface LengthRow {
  size: string;
  length_cm: number;
  height_from?: number;
  height_to?: number;
}

/** One woman of the row and the length she wears. */
export interface Length {
  size: string;
  /** The abaya from the shoulder to the hem, in cm; 0 when the shop left it out. */
  cm: number;
  /** How tall she is, from and to; null when nothing says so. */
  tall: [number, number] | null;
  /** Her photo, `/looks/t1/rail-woman-<n>.webp`, and its width (`PHOTO_HIGH`). */
  woman: number;
  wide: number;
  /** Her height beside the tallest of the row. */
  scale: number;
}

/** The seven women, the shortest first: the photo's number and its width. */
const WOMEN: readonly (readonly [number, number])[] = [
  [7, 544],
  [6, 586],
  [5, 492],
  [4, 568],
  [3, 496],
  [2, 554],
  [1, 458],
];
/** An abaya that ends at the foot is so many cm shorter than who wears it. */
const HEAD_AND_NECK = 19;
/** What one row reaches when nothing says where it ends. */
const REACH = 5;

/** The merchant's table as a row of women, the shortest first. */
export function lengthsOf(table: readonly LengthRow[]): Length[] {
  const rows = table.map((r) => ({ size: r.size, cm: r.length_cm, from: r.height_from || (r.length_cm > 0 ? r.length_cm + HEAD_AND_NECK : 0), to: r.height_to || 0 }));
  if (rows.every((r) => r.from > 0)) rows.sort((a, b) => a.from - b.from);
  const last = rows.length - 1;
  const step = Math.min(0.05, 0.2 / Math.max(1, last));
  return rows.map((r, i) => {
    const to = r.to || rows[i + 1]?.from || r.from + REACH;
    const [woman, wide] = WOMEN[last === 0 ? 6 : Math.round((i * 6) / last)];
    return { size: r.size, cm: r.cm, tall: r.from > 0 ? [Math.min(r.from, to), Math.max(r.from, to)] : null, woman, wide, scale: 1 - (last - i) * step };
  });
}

/** One spelling for a size: «قياس ٥٦» is 56, «لارج» is L. */
const plain = (label: string) => plainSize(toLatinDigits(label).replace(/^\s*(?:قياس|مقاس|size)\s+/i, ""));

/** The lengths a product comes in, by their place in the row, each with
 *  whether it can be bought now. */
export function lengthsIn(product: Product, lengths: readonly Length[]): { at: number; available: boolean }[] {
  const own = productAxes(product).size?.values ?? [];
  return lengths.flatMap((l, at) => {
    const mine = own.filter((v) => plain(v.label) === plain(l.size));
    return mine.length > 0 ? [{ at, available: mine.some((v) => v.available) }] : [];
  });
}
