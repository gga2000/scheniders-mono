// The lime wall and the ground every part of this look stands on.

/** Where the look's own photos live. */
export const PHOTOS = "/example-products/looks/t6_hawa";

/** The wall in the sun, the black that is on it, and the lime on asphalt. */
export const LIME = "#c2d300";
export const TAR = "#11140a";
export const GLOW = "#dbe93a";

/** The road itself: a photo of asphalt that repeats without a seam. */
export const ASPHALT = `${TAR} url(${PHOTOS}/asphalt.webp) 0 0/300px`;

/** All the big words lean the way the bike goes. */
export const LEAN = "[transform:skewX(-9deg)]";

/** The cut-out bike, in parts of its own width: how tall it is, where its
 *  axles are, how wide a wheel's picture and its real tyre are, and how
 *  high above its foot the wall meets the ground. */
export const BIKE = {
  tall: 1127 / 1935,
  rear: [0.1951, 0.6686],
  front: [0.8049, 0.6686],
  wheel: 0.3928,
  tyre: 731 / 1935,
  ground: ((1 - 0.7569) * 1127) / 1935,
} as const;
