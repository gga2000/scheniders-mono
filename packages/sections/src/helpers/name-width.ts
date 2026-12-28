/** About how wide a letter is in a heavy face, in ems. */
function letterWidth(letter: string): number {
  if (/\s/.test(letter)) return 0.22;
  if (/[اأإآلijl.,'!]/.test(letter)) return 0.28;
  if (/[سشصضmwMW&]/.test(letter)) return 0.95;
  if (/[A-Z]/.test(letter)) return 0.66;
  return 0.56;
}

/** About how wide a name is on one line in a heavy face, in ems: enough to
 *  choose a size by, without measuring the text in the browser. Never 0, so
 *  a style can divide by it. */
export function nameWidth(name: string): number {
  const ems = [...name.trim()].reduce((sum, letter) => sum + letterWidth(letter), 0);
  return Math.round(Math.max(ems, 1) * 100) / 100;
}

/** Between two words, in ems. */
const SPACE = 0.24;

/** Letters that stand about as wide as each other in a heavy face:
 *  [letters, ems where one joins the next letter, ems where it does not].
 *  Measured in the browser on Readex Pro, Changa, Rubik and Estedad over
 *  1,600 words of a shop. */
const WIDTHS: readonly [string, number, number][] = [
  ["اأإآ", 0.28, 0.28],
  ["لڵ", 0.35, 0.69],
  ["بتثنيئیێپى", 0.35, 0.76],
  ["رزڕژ", 0.35, 0.35],
  ["هھەة", 0.67, 0.48],
  ["وۆؤدذء", 0.52, 0.52],
  ["م", 0.61, 0.62],
  ["عغحجخچ", 0.66, 0.63],
  ["كکگ", 0.57, 0.86],
  ["فقڤ", 0.58, 0.85],
  ["صضطظ", 0.86, 1],
  ["سش", 0.91, 1.24],
  ["ijlI.,'’!|", 0.29, 0.29],
  ["frt", 0.41, 0.41],
  ["mwMW", 0.83, 0.83],
  ["ABCDEFGHJKLNOPQRSTUVXYZ", 0.63, 0.63],
  // Two words that do not part (`keepUnits`).
  ["\u00a0", SPACE, SPACE],
];
const JOINS_NEXT = /[بتثنيئیێپىلڵهھمعغحجخچكکگفقڤصضطظسش]/;
const ARABIC_LETTER = /[\u0620-\u064a\u066e-\u06d5]/;

/** How wide one word stands in a heavy face, in ems, within about 5%. Closer
 *  than `nameWidth`, which counts a letter the same in every place: for a word
 *  so large that it must not leave its box («إكسسوارات»). Never 0. */
export function wordWidth(word: string): number {
  const letters = [...word.trim()];
  const ems = letters.reduce((sum, letter, i) => {
    const joined = JOINS_NEXT.test(letter) && ARABIC_LETTER.test(letters[i + 1] ?? "");
    const row = WIDTHS.find(([group]) => group.includes(letter));
    return sum + (row ? row[joined ? 1 : 2] : 0.56);
  }, 0);
  return Math.round(Math.max(ems, 0.5) * 100) / 100;
}

/** The words of a title a line can break between: two that a no-break space
 *  holds together («27 انش») are one. */
export const wordsOf = (title: string): string[] => title.trim().split(/[^\S\u00a0]+/);

/** The widest line of a title broken as evenly as its words allow, in ems: on
 *  one line, on two, up to `most`. */
export function lineWidths(title: string, most: number): number[] {
  const words = wordsOf(title).map(wordWidth);
  const line = (from: number, to: number) => words.slice(from, to).reduce((sum, w) => sum + w, SPACE * (to - from - 1));
  // widest[i]: the first i + 1 words, on as many lines as the round is at.
  let widest = words.map((_, i) => line(0, i + 1));
  const rounds = [widest];
  while (rounds.length < most) {
    const before = widest;
    widest = before.map((oneLess, i) => words.slice(1, i + 1).reduce((best, _, k) => Math.min(best, Math.max(before[k], line(k + 1, i + 1))), oneLess));
    rounds.push(widest);
  }
  return rounds.map((round) => Math.round(round[round.length - 1] * 100) / 100);
}
