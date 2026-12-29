/** The part of a line that words fill on average before the next one no
 *  longer fits. */
const FILLED = 0.8;

/** As much of its size as a title gives up to stand on two lines. */
const KEPT = 0.7;

/** The font size of a `Title` in a column this wide: `size` for a few words.
 *  They stand on two lines rather than on three short ones when that costs
 *  them less than a third of their size. A shop's own words are often a whole
 *  sentence, which at full size would fill the screen and run over what
 *  stands below it: it keeps to about `lines` lines, and no word is ever wider
 *  than the column. `--t4-face` is how wide the look's face is set. */
export function titleSize(size: string, column: string, lines = 4): string {
  const ems = (width: string) => `(var(${width},1)*var(--t4-face,1))`;
  const sentence = `max(2rem,${column}*${(lines * FILLED).toFixed(1)}/${ems("--len")})`;
  return `max(min(${size},${column}/${ems("--two")}),min(${size}*${KEPT},${column}/${ems("--word")},${sentence}))`;
}

/** The line height of a title: as close as the look sets its lines, unless the
 *  shop picked a title face that needs more room between them. */
export function titleLines(own: number): string {
  return `max(${own},var(--bk-display-leading,0))`;
}
