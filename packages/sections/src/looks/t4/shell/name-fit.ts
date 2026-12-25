import { nameWidth } from "../../../helpers/name-width";

/** Wider than this, in ems, a name is set on two lines. */
const ONE_LINE = 6.5;

export interface NameFit {
  lines: 1 | 2;
  /** The width of the longest line, in ems: a large name is made as big as
   *  its place allows and no bigger. */
  ems: number;
}

/** How a shop's own name is set large: short ones on one line, long ones on
 *  two of about the same width. */
export function fitName(name: string): NameFit {
  const words = name.trim().split(/\s+/);
  const whole = nameWidth(name);
  if (whole <= ONE_LINE || words.length === 1) return { lines: 1, ems: whole };
  const longerLine = (cut: number) => Math.max(nameWidth(words.slice(0, cut).join(" ")), nameWidth(words.slice(cut).join(" ")));
  return { lines: 2, ems: Math.min(...words.slice(1).map((_, i) => longerLine(i + 1))) };
}
