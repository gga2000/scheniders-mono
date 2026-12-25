// Where a page's sections sit. The store wraps them in a <main> that draws no
// box, between the header and the footer, so each section still lays out as a
// child of the store root although it is not one in the markup. The skins
// reach a section's wrapper through these, never as `[data-store-root] > div`.

const ROOT = "[data-store-root]";

/** The wrappers of a page's sections, on pages where `when` holds: ":has(…)". */
export const pageParts = (when = ""): string => `:is(${ROOT}${when},${ROOT}${when}>main)>div`;

/** What follows a page's sections: the footer and the line under it. */
export const afterPage = (when = ""): string => `${ROOT}${when}>main~*`;
