// Where a page's sections sit. The store wraps them in a <main> that draws no
// box, between the header and the footer, so each section still lays out as a
// child of the store root although it is not one in the markup. The skins
// reach a section's wrapper through these, never as `[data-store-root] > div`.

const ROOT = "[data-store-root]";

/** The wrappers of a page's sections, on pages where `when` holds: ":has(…)". */
export const pageParts = (when = ""): string => `:is(${ROOT}${when},${ROOT}${when}>main)>div`;

/** The height of the line above the header, when the store shows one: what a
 *  part that fills the first screen leaves for it. */
export const PROMO_CSS = `${ROOT}:has(>[data-section-type=announcement_bar]){--t1-promo:2rem}@media(min-width:640px){${ROOT}:has(>[data-section-type=announcement_bar]){--t1-promo:1.75rem}}`;
