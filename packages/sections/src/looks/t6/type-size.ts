// How large a few words can stand in a place. They are measured by their
// letters, broken over one line, two or more, and the breaking that lets them
// be largest wins. CSS does the choosing, so it holds in every window.

import { blockWidth } from "../t3/mist/letters";

/** `wide` and `high` are the place, in CSS; `stretch` is how much wider the
 *  look's own title letters are than the measured ones. */
export function largestType(text: string, { wide, high, leading, stretch }: { wide: string; high: string; leading: number; stretch: number }): string {
  const words = text.trim().split(/\s+/).length;
  const sizes = Array.from({ length: Math.min(words, 4) }, (_, i) => {
    const across = blockWidth(text, i + 1) * stretch;
    return `min(calc(${wide} / ${across.toFixed(2)}), calc(${high} / ${((i + 1) * leading).toFixed(2)}))`;
  });
  return sizes.length === 1 ? sizes[0] : `max(${sizes.join(", ")})`;
}
