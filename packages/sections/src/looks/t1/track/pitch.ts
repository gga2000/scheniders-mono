// What the sport shop is made of: a goal in painted steel, white cord, and
// white paint on the ground before a sunlit wall. Steel is white in every
// palette; cord and paint are `--bk-chalk`, white wherever white can be seen.

import { flat, SHADE, shade, TILE } from "../plaster";

export { flat, SHADE, shade, TILE };

/** A tube in white paint with the sun on its upper left side. `to` goes across
 *  it. */
export const steel = (to: "right" | "bottom") => `linear-gradient(to ${to},#cfc9c2,#fff 22%,#f7f4ef 48%,#b7ada4 86%,#9d938a)`;

/** The goal's two posts and its bar, `--tube` thick, along the edges of a box,
 *  as layers of a background; `paint` is what each is filled with. */
export const frame = (paint: (to: "right" | "bottom") => string) =>
  `${paint("bottom")} 0 0/100% var(--tube) no-repeat,${paint("right")} 0 0/var(--tube) 100% no-repeat,${paint("right")} 100% 0/var(--tube) 100% no-repeat`;

/** The net as it hangs before its code runs: two rows of the honeycomb in one
 *  tile, 1em wide, in step with `net.ts`. */
const TWO_ROWS =
  "M0 6.35L22-6.35L44 6.35M0 31.65L22 44.35L44 31.65M0 82.35L22 69.65L44 82.35M0 6.35V31.65M44 6.35V31.65M22 44.35V69.65";
const HONEYCOMB = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='76' preserveAspectRatio='none' viewBox='0 0 44 76'><path fill='none' stroke='#000' stroke-width='2.2' stroke-linecap='round' d='${TWO_ROWS}'/></svg>`,
)}") 0 0/1em 1.732em round`;
export const NET = `-webkit-mask:${HONEYCOMB};mask:${HONEYCOMB}`;

/** The pitch from above is mown in stripes of two tones: `--lane`, the page's
 *  own, and `--stripe`, a little lighter. On a dark page both are lit. */
export const MOWN = "--lane:var(--bk-surface);--stripe:color-mix(in oklab,var(--bk-surface) 87%,var(--bk-chalk))";
export const MOWN_IN_THE_DARK = "--lane:color-mix(in oklab,var(--bk-surface) 90%,var(--bk-ink));--stripe:color-mix(in oklab,var(--bk-surface) 78%,var(--bk-ink))";

/** The ground before the wall: its own hue in the shade of the wall, lighter
 *  toward the shopper, with the goal line painted on it (`--painted` in another
 *  strength of chalk). */
export const GROUND = `--ground:color-mix(in oklab,var(--bk-surface) 78%,var(--shade));background:linear-gradient(${shade(30)},transparent 1.5rem),${TILE} 30% 60%/150rem,var(--spot,none),${flat("var(--painted,var(--bk-chalk))")} 0 .9rem/100% .5rem no-repeat,linear-gradient(var(--ground),var(--bk-surface));background-blend-mode:normal,hard-light,normal,normal,normal`;
