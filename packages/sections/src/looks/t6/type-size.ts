// How large a few words can stand in a place. They are measured by their
// letters, broken over one line, two or more, and the breaking that lets them
// be largest wins. CSS does the choosing, so it holds in every window.

import { blockWidth } from "../t3/mist/letters";

interface Place {
  /** The place, in CSS. */
  wide: string;
  high: string;
  leading: number;
  /** From one line to the next, where that must be more than `leading`. */
  between?: number;
  /** How much wider the look's own title letters are than the measured ones. */
  stretch: number;
}

/** The words on one line, two or more: how wide, in em, and how large. */
export function waysToBreak(text: string, { wide, high, leading, between, stretch }: Place): { across: number; size: string }[] {
  const words = text.trim().split(/\s+/).length;
  return Array.from({ length: Math.min(words, 4) }, (_, i) => {
    const across = blockWidth(text, i + 1) * stretch;
    const tall = between === undefined ? (i + 1) * leading : leading + i * between;
    return { across, size: `min(calc(${wide} / ${across.toFixed(2)}), calc(${high} / ${tall.toFixed(2)}))` };
  });
}

export function largestType(text: string, place: Place): string {
  const sizes = waysToBreak(text, place).map((way) => way.size);
  return sizes.length === 1 ? sizes[0] : `max(${sizes.join(", ")})`;
}
