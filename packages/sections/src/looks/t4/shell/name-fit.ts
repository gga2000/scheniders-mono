import { nameWidth } from "../../../helpers/name-width";

/** Wider than this, in ems, a name is set on two lines. */
const ONE_LINE = 6.5;

export interface NameFit {
  lines: 1 | 2;
  /** The width of the longest line, in ems: a large name is made as big as
   *  its place allows and no bigger. */
  ems: number;
}

/** Words in Latin letters, which some of the faces set wider than Arabic
 *  ones: the look then gives them a `--t4-face` of their own. */
export const isLatin = (text: string): boolean => /[a-z]/i.test(text);

/** The wider of the two lines, in ems, when words are set on two lines of
 *  about the same width. */
export function onTwoLines(text: string): number {
  const words = text.trim().split(/\s+/);
  if (words.length === 1) return nameWidth(text);
  const longerLine = (cut: number) => Math.max(nameWidth(words.slice(0, cut).join(" ")), nameWidth(words.slice(cut).join(" ")));
  return Math.min(...words.slice(1).map((_, i) => longerLine(i + 1)));
}

/** How a shop's own name is set large: short ones on one line, long ones on
 *  two of about the same width. */
export function fitName(name: string): NameFit {
  const whole = nameWidth(name);
  if (whole <= ONE_LINE || !/\s/.test(name.trim())) return { lines: 1, ems: whole };
  return { lines: 2, ems: onTwoLines(name) };
}
