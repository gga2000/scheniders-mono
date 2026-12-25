// The camp every part of this look stands in.

/** Where the look's own photos live. */
export const PHOTOS = "/example-products/looks/t6_kashta";

/** The ember in the night, and the two inks: one for the dark hours, one for
 *  the light ones. */
export const EMBER = "#ff9a3d";
export const CREAM = "#fff1df";
export const DUSK = "#2a1533";

/** What follows the camp slides up over it like a sheet, in the morning's
 *  light. The two rows a store places by itself (../finding) come first and
 *  either may have nothing to show, so the sheet is the box of the first part
 *  with something in it. */
const CAMP = "div:has(>[data-section-type=camp_hours])";
const EMPTY = "div:has(>[data-section-type]:empty)";
export const SHEET = `[data-store-root] :is(${CAMP},${CAMP}+${EMPTY},${CAMP}+${EMPTY}+${EMPTY})+div:has(>[data-section-type]:not(:empty))`;
