// Where a page's sections sit. The store wraps them in a <main> that draws no
// box, between the header and the footer, so each section still lays out as a
// child of the store root although it is not one in the markup. The skins
// reach a section's wrapper through these, never as `[data-store-root] > div`.

import { LG_CONTENT_BOX } from "../../helpers/utils";

const ROOT = "[data-store-root]";

/** The wrappers of a page's sections, on pages where `when` holds: ":has(…)". */
export const pageParts = (when = ""): string => `:is(${ROOT}${when},${ROOT}${when}>main)>div`;

/** What follows a page's sections: the footer and the line under it. */
export const afterPage = (when = ""): string => `${ROOT}${when}>main~*`;

/** How wide a look's page is: `rem` on every screen up to 1600px, then the
 *  same share of the screen up to `most`, so on a big monitor the shop is not
 *  a narrow strip down the middle. The look's own parts read it as
 *  `var(--look-room, …)`; shared sections, which keep to a fixed 72rem box,
 *  are moved to it here. `:where` leaves the page skins the last word. */
export const roomCss = (rem: number, most: number): string => `${ROOT}{--look-room:clamp(${rem}rem,${rem}vw,${most}rem)}
@media(min-width:1024px){:where(${ROOT}) [class*="${LG_CONTENT_BOX}"]{padding-inline:max(2rem,calc((100% - var(--look-room))/2))}}`;

/** The height of the line above the header, when the store shows one: what a
 *  part that fills the first screen leaves for it. */
export const PROMO_CSS = `${ROOT}:has(>[data-section-type=announcement_bar]){--t1-promo:2rem}@media(min-width:1024px){${ROOT}:has(>[data-section-type=announcement_bar]){--t1-promo:1.75rem}}`;
