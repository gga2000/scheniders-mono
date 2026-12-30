// Where a page's sections sit. The store wraps them in a <main> that draws no
// box, between the header and the footer, so each section still lays out as a
// child of the store root although it is not one in the markup. The skins
// reach a section's wrapper through these, never as `[data-store-root] > div`.

const ROOT = "[data-store-root]";

/** The wrappers of a page's sections, on pages where `when` holds: ":has(…)". */
export const pageParts = (when = ""): string => `:is(${ROOT}${when},${ROOT}${when}>main)>div`;

/** Not drawn, and still read out by a screen reader. */
export const HEARD_ONLY = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";

/** The height of the line above the header, when the store shows one: what a
 *  part that fills the first screen leaves for it. */
export const PROMO_CSS = `${ROOT}:has(>[data-section-type=announcement_bar]){--t1-promo:calc(min(.8125rem,3.8vw) * 1.5 + .75rem)}@media(min-width:640px){${ROOT}:has(>[data-section-type=announcement_bar]){--t1-promo:1.75rem}}`;
