// A product photo with nothing behind it can stand straight on the page: it
// overlaps its neighbour, hangs from a rail, steps out of its box. The looks'
// own example photos of these templates are cut out that way; a shop's
// photo has its background, so it keeps a plate of its own.

const CUT_OUT = /\/example-products\/looks\/t1_(?:outfit|boxes|lapis|rail|track)\/p\d+\.webp$/;

export const isCutOut = (src: string | null | undefined): boolean => CUT_OUT.test(src ?? "");

/** Our example shoes stand wider than tall. */
const WIDE = /\/t1_(?:boxes\/p[1-4]|outfit\/p(?:9|1[0-2])|track\/p[25])\.webp$/;

export const isWideCutOut = (src: string | null | undefined): boolean => WIDE.test(src ?? "");

/** Of our shoes these reach high in their photo: a title over them keeps its
 *  distance. */
const TALL = /\/t1_outfit\/p1[12]\.webp$/;

export const isTallCutOut = (src: string | null | undefined): boolean => TALL.test(src ?? "");

/** Our example trousers and skirts fill half the width of their photo. */
const SLIM = /\/t1_outfit\/p[5-8]\.webp$/;

export const isSlimCutOut = (src: string | null | undefined): boolean => SLIM.test(src ?? "");

/** Our own photos of a jewel being worn stand before a wall in Lapis's own
 *  blue, so there the photo has no edge: it goes on as the page. */
const LAPIS_WALL = /\/looks\/t1_lapis\/(?:w\d+|campaign)\.webp$/;

export const isOnLapisWall = (src: string | null | undefined): boolean => LAPIS_WALL.test(src ?? "");

/** Our photo of three women in clothes from the shop has free floor in front
 *  of their feet, which ends in one plain colour (`outfit/skin.tsx`). */
const TOGETHER = /\/looks\/t1_outfit\/campaign\.webp$/;

export const isTogether = (src: string | null | undefined): boolean => TOGETHER.test(src ?? "");

/** Our photo of three women walking past the abaya shop's wall is cut out of
 *  it, with their shadow (`rail/passage.css.ts`). */
const WALK = /\/looks\/t1_rail\/walk\.webp$/;

export const isWalk = (src: string | null | undefined): boolean => WALK.test(src ?? "");

/** And our photo of a goalkeeper in full flight (`track/dive.css.ts`). */
const KEEPER = /\/looks\/t1_track\/keeper\.webp$/;

export const isKeeper = (src: string | null | undefined): boolean => KEEPER.test(src ?? "");
