// What two products say about each other: the facts both of them have, and
// their amounts where they count the same thing.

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

export const inCommon = (a: readonly Spec[], b: readonly Spec[]): number => a.filter((s) => b.some((x) => x.key === s.key)).length;

/** Things of one kind: enough facts in common, and most of their amounts not far apart. */
export function areRivals(a: readonly Spec[], b: readonly Spec[]): boolean {
  if (inCommon(a, b) < IN_COMMON) return false;
  const amounts = a.flatMap((s) => {
    const both = bothAmounts(s, b.find((x) => x.key === s.key));
    return both ? [both] : [];
  });
  return amounts.filter((both) => Math.max(...both) > FAR_APART * Math.min(...both)).length * 2 <= amounts.length;
}
