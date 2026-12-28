// The colours of the desk's light strip, end to end: white, then once round.
// Text only: the look's CSS paints the strip with them, the browser half reads
// the place of a finger as one.

/** Where the round of colours begins; before it the strip is white. */
const ROUND = 0.1;

/** How light a colour is drawn at each part of the round, so that a blue lights
 *  the room as well as a yellow does. */
const LIGHTNESS: readonly [hue: number, percent: number][] = [
  [0, 56],
  [36, 53],
  [56, 50],
  [130, 45],
  [186, 48],
  [220, 59],
  [250, 66],
  [282, 63],
  [326, 59],
  [360, 56],
];

function lightnessOf(hue: number): number {
  const i = Math.max(1, LIGHTNESS.findIndex(([h]) => h >= hue));
  const [a, from] = LIGHTNESS[i - 1];
  const [b, to] = LIGHTNESS[i];
  return from + ((to - from) * (hue - a)) / (b - a);
}

/** The colour at one place of the strip, 0 to 1. */
export function lightAt(place: number): string {
  if (place >= ROUND) {
    const hue = ((place - ROUND) / (1 - ROUND)) * 360;
    return `hsl(${hue.toFixed(1)} 100% ${lightnessOf(hue).toFixed(1)}%)`;
  }
  // From white into the first red, without a jump.
  const near = Math.max(0, place / ROUND) ** 2;
  return `hsl(0 ${(30 + 70 * near).toFixed(1)}% ${(95 - 39 * near).toFixed(1)}%)`;
}

/** Between these hues the light is too deep for black words. */
const DEEP: readonly [from: number, to: number] = [225, 261];

/** The words on a button in the colour of one place of the strip. */
export function wordsAt(place: number): string {
  const hue = ((place - ROUND) / (1 - ROUND)) * 360;
  return hue > DEEP[0] && hue < DEEP[1] ? "#fff" : "#000";
}

const channels = (rgb: string): [r: number, g: number, b: number] => {
  const [r = 0, g = 0, b = 0] = (rgb.match(/[\d.]+/g) ?? []).map(Number);
  return [r, g, b];
};

/** The place of a colour the browser wrote as «rgb(…)»: grey, black and white
 *  stand at the white end. */
export function placeOf(rgb: string): number {
  const [r, g, b] = channels(rgb);
  const top = Math.max(r, g, b);
  const span = top - Math.min(r, g, b);
  if (top < 26 || span < top * 0.18) return 0;
  const sixth = top === r ? ((g - b) / span + 6) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return ROUND + (sixth / 6) * (1 - ROUND);
}

/** The light a shop's main colour gives: the colour itself, or, when it is too
 *  dark to light a room (navy, wine, black), the strip's light of that colour. */
export const lightOf = (rgb: string): string => (Math.max(...channels(rgb)) >= 230 ? rgb : lightAt(placeOf(rgb)));

/** Black, or as good as: a button in it can't be seen in the dark room. */
export const isNight = (rgb: string): boolean => Math.max(...channels(rgb)) < 64;

/** The next place on the round, `by` further on; it never stops at white. */
export const roundFrom = (place: number, by: number): number => ROUND + ((((place - ROUND) / (1 - ROUND) + by) % 1) + 1) % 1 * (1 - ROUND);

/** The strip itself. */
export const STRIP = `linear-gradient(90deg,${Array.from({ length: 19 }, (_, i) => lightAt(i / 18)).join(",")})`;
