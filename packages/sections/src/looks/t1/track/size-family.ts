/** A shopper has one shoe number and one clothes letter: the two are kept
 *  apart, so taking lane 42 never forgets that they wear L. */
export type SizeFamily = "number" | "letter";

export function sizeFamily(label: string): SizeFamily {
  return /^\s*\d+([.,/-]\d+)?\s*$/.test(label) ? "number" : "letter";
}
