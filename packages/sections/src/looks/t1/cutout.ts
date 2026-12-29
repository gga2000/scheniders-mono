// A product photo with nothing behind it can stand straight on the page: it
// overlaps its neighbour, hangs from a rail, steps out of its box. The looks'
// own example photos of these templates are cut out that way; a shop's
// photo has its background, so it keeps a plate of its own.

const CUT_OUT = /\/example-products\/looks\/t1_(?:outfit|boxes|lapis|rail|track)\/p\d+\.webp$/;

export const isCutOut = (src: string | null | undefined): boolean => CUT_OUT.test(src ?? "");

/** Our example shoes are photographed from the side, wider than tall. */
const WIDE = /\/t1_(?:boxes\/p[1-4]|track\/p[136])\.webp$/;

export const isWideCutOut = (src: string | null | undefined): boolean => WIDE.test(src ?? "");
