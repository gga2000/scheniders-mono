// How wide a name comes out in heavy letters, in em, before the page has
// drawn it: enough to give every shop's name and every perfume's the
// largest size its place can hold. An Arabic letter is narrow while it is
// joined to the next one and wide where the word ends.

const ARABIC = /[\u0620-\u064a\u066e-\u06d5\u06fa-\u06ff]/;
/** Letters, the width while joined to the next letter, and at the end. */
const WIDTHS: readonly [letters: RegExp, joined: number, last: number][] = [
  [/[\u064b-\u065f\u0670\u200b-\u200f\u2066-\u2069]/, 0, 0],
  [/[اأإآٱ]/, 0.28, 0.28],
  [/[رزڕژ]/, 0.36, 0.36],
  [/[دذ]/, 0.54, 0.54],
  [/[وؤۆۇۋ]/, 0.57, 0.57],
  [/[ةەء]/, 0.6, 0.6],
  [/[بتثپ]/, 0.38, 0.99],
  [/[نيىئیێ]/, 0.38, 0.85],
  [/[لڵ]/, 0.38, 0.83],
  [/[جحخچ]/, 0.71, 0.74],
  [/[سش]/, 0.99, 1.44],
  [/[صض]/, 1.15, 1.6],
  [/[طظ]/, 0.9, 0.98],
  [/[عغ]/, 0.74, 0.76],
  [/[فڤ]/, 0.67, 1.13],
  [/[ق]/, 0.67, 0.91],
  [/[كگک]/, 0.77, 0.99],
  [/[م]/, 0.7, 0.82],
  [/[هھ]/, 0.92, 0.62],
  [/\s/, 0.17, 0.17],
  [/[iljItfr.,'’!|:-]/, 0.36, 0.36],
  [/[mMW&@%]/, 0.9, 0.9],
  [/[wA-Z0-9]/, 0.67, 0.67],
];
const ANY = 0.55;

export function emWidth(text: string): number {
  const letters = [...text];
  return letters.reduce((sum, c, i) => {
    const [, joined, last] = WIDTHS.find(([re]) => re.test(c)) ?? [null, ANY, ANY];
    return sum + (ARABIC.test(letters[i + 1] ?? "") ? joined : last);
  }, 0);
}

const SPACE = emWidth(" ");
const words = (name: string) => name.trim().split(/\s+/);

/** The widest word: a name never sets larger than lets it stay whole. */
export const widestWord = (name: string) => Math.max(...words(name).map(emWidth));

/** How many lines words of these widths take in a block this wide. */
function linesIn(widths: number[], em: number): number {
  let lines = 1;
  widths.reduce((line, w) => {
    if (line + SPACE + w <= em) return line + SPACE + w;
    lines += 1;
    return w;
  });
  return lines;
}

/** The narrowest block, in em, that holds the name in this many lines: a
 *  box's width over it is the largest type the box can take. */
export function blockWidth(name: string, lines: number): number {
  const widths = words(name).map(emWidth);
  const widest = Math.max(...widths);
  // The widest line is some run of the words, so one of the runs is it.
  const runs = widths.flatMap((_, i) => widths.slice(i).map((_, j) => widths.slice(i, i + j + 1).reduce((a, b) => a + SPACE + b)));
  return Math.max(1, Math.min(...runs.filter((em) => em >= widest && linesIn(widths, em) <= lines)));
}

/** The name, with words left off its end when this many lines of a block
 *  this wide cannot hold them all. */
export function shorten(name: string, lines: number, em: number): string {
  const all = words(name);
  const first = (n: number) => `${all.slice(0, n).join(" ").replace(/[،,.:|–-]+$/, "").trim()}…`;
  let n = all.length;
  while (n > 1 && blockWidth(first(n), lines) > em) n -= 1;
  return n === all.length ? name : first(n);
}

/** A name's size in CSS: the largest, between `least` and `most` rem, that
 *  keeps it to this many lines of a box this wide. */
export const sizeFor = (name: string, lines: number, box: string, least: number, most: number) =>
  `clamp(${least}rem,${box}/${(blockWidth(name, lines) * 1.05).toFixed(2)},${most}rem)`;
