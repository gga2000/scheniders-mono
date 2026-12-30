/** A shopper has one shoe number and one clothes letter: the two are kept
 *  apart, so taking lane 42 never forgets that they wear L. */
export type SizeFamily = "number" | "letter";

export function sizeFamily(label: string): SizeFamily {
  return /^\s*\d+([.,/-]\d+)?\s*$/.test(label) ? "number" : "letter";
}

/** Whether the next size on the ladder is of another kind of goods: letters
 *  after numbers, or a jump up the scale, as from gloves (10) to shoes (40). */
export function endsKind(label: string, next: string | undefined): boolean {
  if (next === undefined) return false;
  if (sizeFamily(label) !== sizeFamily(next)) return true;
  const [here, there] = [parseFloat(label), parseFloat(next)];
  return there > here * 1.5 && there - here > 4;
}
