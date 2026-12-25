// The shop's one blue, dark and light. `--t4n-blue` is the store's page
// colour, kept under its own name because a white sheet changes the page
// colour for everything on it.

/** What is written on paper or on gold: the blue, nearly black. */
export const INK = "color-mix(in srgb,var(--t4n-blue) 26%,black)";
/** The blue at night: the menu, the footer. */
export const NIGHT = "color-mix(in srgb,var(--t4n-blue) 38%,black)";
/** The white of a page, with a little of the shop's blue in it. */
export const PAPER = "color-mix(in srgb,var(--t4n-blue) 5%,white)";

/** Makes an element a white sheet: the store's own names for ink, page and
 *  lines mean dark on white for everything in it. */
export const SHEET = [
  `--bk-surface:${PAPER}`,
  "--bk-surface-alt:color-mix(in srgb,var(--t4n-blue) 11%,white)",
  `--bk-ink:${INK}`,
  "--bk-ink-soft:color-mix(in srgb,var(--t4n-blue) 34%,color-mix(in srgb,black 62%,white))",
  "--bk-ink-faint:color-mix(in srgb,var(--t4n-blue) 30%,color-mix(in srgb,black 48%,white))",
  "--bk-divider:color-mix(in srgb,var(--t4n-blue) 20%,white)",
  "--bk-danger:color-mix(in srgb,red 72%,black)",
  "color:var(--bk-ink)",
].join(";");
