// The size of a few big words in one of these looks' title letters. The shared
// measure knows the letters of one heavy font. Each of these fonts draws them a
// little narrower or wider, and its English letters wider than its Arabic ones:
// without that, "Handbag" broke in the middle.

import { largestType } from "../t6/type-size";

/** The widest a font's names come out over the measured letters: Arabic and
 *  Kurdish ones, then any with English letters in them. */
const FONTS = {
  vazirmatn: [0.95, 1.04],
  changa: [1.04, 1.07],
  mada: [1, 1.06],
  almarai: [1.06, 1.13],
} as const;

/** The largest type for these words in the place `--wide` by `--high`. */
export const titleSize = (words: string, font: keyof typeof FONTS, leading: number): string =>
  largestType(words, { wide: "var(--wide)", high: "var(--high)", leading, stretch: FONTS[font][/[A-Za-z]/.test(words) ? 1 : 0] });
