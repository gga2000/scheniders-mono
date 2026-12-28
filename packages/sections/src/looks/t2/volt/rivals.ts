// What two products say about each other: the facts both of them have, and
// their amounts where they count the same thing.

import { normalizeArabic } from "@scheniders/shared/arabic-search";
import { writtenAmount, type Spec } from "../kit";

/** Facts two products must have in common to be worth comparing. */
const IN_COMMON = 2;
/** One amount this many times the other: a tablet's screen beside a watch's. */
const FAR_APART = 3;

/** Both amounts of a fact; null when they are not amounts of the same unit. */
export function bothAmounts(a: Spec | undefined, b: Spec | undefined): [number, number] | null {
  if (!a || !b) return null;
  const x = a.amount ?? writtenAmount(a.value);
  const y = b.amount ?? writtenAmount(b.value);
  if (!x || !y || x.unit !== y.unit || Math.max(x.number, y.number) <= 0) return null;
  return [x.number, y.number];
}

/** Facts of which less is as good or better: a longer bar would praise the
 *  heavier phone. */
const LESS_IS_FINE = /وزن|سمك|زمن الاستجابه|وقت الشحن|weight|thick|response|latency|charging time|کێش|ئەستوور/i;

/** How long the bars of a fact run, in percent of the larger amount; null where
 *  there are no two amounts, or more of it says nothing good. */
export function barWidths(a: Spec | undefined, b: Spec | undefined): number[] | null {
  const both = bothAmounts(a, b);
  if (!a || !both || LESS_IS_FINE.test(`${a.key} ${normalizeArabic(a.label)} ${a.label}`)) return null;
  return both.map((n) => Math.max(4, (n / Math.max(...both)) * 100));
}

export const inCommon = (a: readonly Spec[], b: readonly Spec[]): number => a.filter((s) => b.some((x) => x.key === s.key)).length;

export interface Rival {
  /** Its category, or its own id where that one does not say what it is. */
  kind: string;
  specs: readonly Spec[];
}

/** Two of one kind, a phone and a phone and never a phone and a headset that
 *  has a battery too: enough facts in common, and most of their amounts not far
 *  apart. */
export function areRivals(a: Rival, b: Rival): boolean {
  if (a.kind !== b.kind || inCommon(a.specs, b.specs) < IN_COMMON) return false;
  const amounts = a.specs.flatMap((s) => {
    const both = bothAmounts(s, b.specs.find((x) => x.key === s.key));
    return both ? [both] : [];
  });
  return amounts.filter((both) => Math.max(...both) > FAR_APART * Math.min(...both)).length * 2 <= amounts.length;
}
