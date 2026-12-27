// Titles in these looks' heavy letters, as large as their place allows. A
// shop writes in Arabic or in Latin letters whatever language the page is
// in, and the Latin ones come out wider.

import { largestType, waysToBreak } from "../t6/type-size";

const LATIN = /[A-Za-z]/;

/** How much wider a look's title letters are than the measured ones. */
export type Stretch = readonly [arabic: number, latin: number];
export const CAIRO: Stretch = [1.06, 1];
export const MADA: Stretch = [1.04, 1.03];
export const RUBIK: Stretch = [1, 1.2];
export const TAKKA: Stretch = [1.04, 1.1];
export const VAZIR: Stretch = [0.95, 1.08];

interface Place {
  wide: string;
  high: string;
  leading: number;
}

/** How far a word goes under its line, in em, in all five fonts: the dots of
 *  a last «ي» hang lowest, then the tails of «ح» and «ع». */
const under = (word: string) => (/[يئ]$/.test(word) ? 0.48 : /[جچحخعغ]$/.test(word) ? 0.38 : 0.3);
/** And over it: a mark or a hamza on a tall letter, the dots of «ش». */
const over = (word: string) => (/[\u064b-\u0652أآ]/.test(word) ? 0.98 : /[شث]/.test(word) ? 0.85 : 0.72);

/** How far apart a title's lines stand: `least`, or more where the dots of
 *  one line would be read as the next one's («علّي» over «الصوت»). */
export function titleLeading(text: string, least: number): number {
  const words = text.trim().split(/\s+/);
  if (words.length < 2 || LATIN.test(text)) return least;
  const need = Math.max(...words.slice(0, -1).map(under)) + Math.max(...words.slice(1).map(over)) + 0.1;
  return Math.max(least, Number(need.toFixed(2)));
}

const inLetters = (text: string, place: Place, [arabic, latin]: Stretch) => ({ ...place, between: titleLeading(text, place.leading), stretch: LATIN.test(text) ? latin : arabic });

export const titleType = (text: string, place: Place, stretch: Stretch): string => largestType(text, inLetters(text, place, stretch));

/** How wide the block is that `titleType` reckoned with, for a title whose
 *  letters change weight: thin ones would fit on fewer lines, and the words
 *  would jump from line to line as they grow. For the element that has the
 *  size, where 1em is it: every other way to break the words is smaller, and
 *  falls far below zero. */
export function titleWidth(text: string, place: Place, stretch: Stretch): string {
  const ways = waysToBreak(text, inLetters(text, place, stretch)).map(({ across, size }) => `calc(${(across * 1.04).toFixed(2)} * ${size} - 1000 * (1em - ${size}))`);
  return ways.length === 1 ? ways[0] : `max(${ways.join(", ")})`;
}
