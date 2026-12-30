// A look is drawn for the title face it opens in, but a shop can pick another:
// up to 1.7 times as wide, with letters that need more room between two lines
// (title-faces.ts in shared).

/** How much smaller a line of a set size must be to stay as long as it was
 *  drawn (`--t1-snug`), and the closest the face lets two lines stand
 *  (`--t1-lead`): 1 and 0 in the look's own face. `own` is how wide that one
 *  stands in title-faces.ts. `--t1-other` is 1 when the shop picked another. */
export const titleFace = (own: number) =>
  `[data-store-root]{--t1-snug:min(1,${own}/var(--bk-display-wide,${own}));--t1-other:min(1,max(var(--bk-display-wide,${own}) - ${own},${own} - var(--bk-display-wide,${own}))*9999);--t1-lead:calc(var(--t1-other)*var(--bk-display-leading,0))}`;

/** The line height of a title drawn with `own`. A part of the look on the page
 *  of another look goes by the face alone. */
export const lead = (own: number | string) => `max(${own},var(--t1-lead,var(--bk-display-leading,0)))`;

/** A line in the title face that must stay in its place: `size` in the look's
 *  own face, smaller in a wider one, never under `least`. */
export const snug = (size: string, least: string) => `max(${least},${size}*var(--t1-snug,1))`;

/** How wide one digit stands, in ems: `own` in the look's face, and in any
 *  other as wide as the widest title face draws it. */
export const digit = (own: number) => `(${own} + ${+(0.62 - own).toFixed(3)}*var(--t1-other,1))`;

/** A price that must stay in its place: of `size` where the place is wide
 *  enough for its number (`--chars`) and its unit (`unit` ems), else of what
 *  the place takes. Where that would be too small to read, the unit goes
 *  under the number. */
export const priceIn = (place: string, size: string, own: number, unit: number) => {
  const line = `min(${size},(${place})/(var(--chars)*${digit(own)} + ${unit} + .15*var(--t1-other,1)))`;
  return `display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .25rem;font-size:max(${line},min(1rem,(${place})/(var(--chars)*${digit(own)}),(.75rem - ${line})*9999))`;
};

/** A name that may be cut is cut at its box, and the dots of the last line
 *  (ي, پ, چ) hang below the line: the box ends under them, and what follows
 *  the name stays where it was. */
export const DOTS = "padding-bottom:.2em;margin-bottom:-.2em";

/** A name of a product too long for its place ends after two lines. Only such a
 *  name is cut: the lowest strokes of some title faces reach below the dots. */
export const CUT_AT_TWO = `display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;line-height:1.5;${DOTS}`;
