// The colours of the desk's light strip, end to end: white, then once round.
// Text only: the look's CSS paints the strip with them, the browser half reads
// the place of a finger as one.

/** Where the round of colours begins; before it the strip is white. */
const ROUND = 0.1;

/** How light a colour is drawn at each part of the round, so that a blue lights
 *  the room as well as a yellow does. Every blue and violet stays deep enough
 *  for white words: black ones on them pass a contrast count, not the eye. */
const LIGHTNESS: readonly [hue: number, percent: number][] = [
  [0, 56],
  [36, 53],
  [56, 50],
  [130, 45],
  [186, 48],
  [213, 48.2],
  [220, 55.5],
  [232, 63],
  [250, 66],
  [262, 64.5],
  [274, 60.2],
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
  // From a plain white into the first red, without a jump.
  const near = Math.max(0, place / ROUND) ** 2;
  return `hsl(0 ${(100 * near).toFixed(1)}% ${(95 - 39 * near).toFixed(1)}%)`;
}

/** Between these hues, the blues and violets, the light takes white words. */
const DEEP: readonly [from: number, to: number] = [213, 274];

/** The words on a button in the colour of one place of the strip. */
export function wordsAt(place: number): string {
  const hue = ((place - ROUND) / (1 - ROUND)) * 360;
  return hue > DEEP[0] && hue < DEEP[1] ? "#fff" : "#000";
}

type Channels = [r: number, g: number, b: number];

/** A colour as the browser writes it («rgb(…)») or as the shop does («#rrggbb»). */
const channels = (colour: string): Channels => {
  const hex = colour.trim().startsWith("#");
  const [r = 0, g = 0, b = 0] = (colour.match(hex ? /[\da-f]{2}/gi : /[\d.]+/g) ?? []).map((part) => (hex ? parseInt(part, 16) : Number(part)));
  return [r, g, b];
};

/** Which sixth of the round a colour stands in (red 0, green 2, blue 4), its
 *  strongest channel, and how far its weakest lies under that. */
function hueOf(rgb: Channels): { sixth: number; top: number; span: number } {
  const [r, g, b] = rgb;
  const top = Math.max(r, g, b);
  const span = top - Math.min(r, g, b);
  if (span === 0) return { sixth: 0, top, span };
  return { sixth: top === r ? ((g - b) / span + 6) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4, top, span };
}

/** The place of a colour the browser wrote as «rgb(…)»: grey, black and white
 *  stand at the white end. */
export function placeOf(rgb: string): number {
  const { sixth, top, span } = hueOf(channels(rgb));
  return top < 26 || span < top * 0.18 ? 0 : ROUND + (sixth / 6) * (1 - ROUND);
}

/** The light a shop's main colour gives: the colour itself, or, when it is too
 *  dark to light a room (navy, wine, black), the strip's light of that colour. */
export const lightOf = (rgb: string): string => (Math.max(...channels(rgb)) >= 230 ? rgb : lightAt(placeOf(rgb)));

/** Black, or as good as: a button in it can't be seen in the dark room. */
export const isNight = (rgb: string): boolean => Math.max(...channels(rgb)) < 64;

/** How bright a colour is, 0 to 1, as WCAG counts it. */
const brightness = (rgb: Channels): number => {
  const [r, g, b] = rgb.map((c) => (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (one: string, other: string): number => {
  const [dark, bright] = [one, other].map((c) => brightness(channels(c))).sort((a, b) => a - b);
  return (bright + 0.05) / (dark + 0.05);
};
/** The shop's colours that may be shades of its main one: the night of a red room
 *  is a little red, and so are its cards and a slip of paper in it. */
export const SHADES = ["surface", "surface-alt", "secondary", "secondary-on-ink", "accent", "accent-on-ink", "paper", "ink-on-paper", "decor-a", "on-decor", "ink-on-decor"] as const;

/** Colours of one kit stand together when their hues lie this near, in sixths. */
const KIN = 0.7;

/** A shade of the shop's main colour as another light would draw it: as bright and
 *  as deep, in that light's hue. A colour of its own stays what it is. */
export function shadeIn(shade: string, main: string, light: string): string {
  const [own, from, to] = [shade, main, light].map(channels);
  const [mine, theirs, next] = [own, from, to].map(hueOf);
  const apart = Math.abs(mine.sixth - theirs.sixth);
  if (mine.span === 0 || theirs.span === 0 || Math.min(apart, 6 - apart) > KIN) return shade;
  // One channel full, the others as far under it as in the shade, of the light's hue.
  const depth = next.top === 0 ? 0 : (mine.span / mine.top) / next.top;
  const full = to.map((c) => 1 - (next.top - c) * depth);
  let [low, high] = [0, 255 / Math.max(...full)];
  const as = (much: number): Channels => [full[0] * much, full[1] * much, full[2] * much];
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2;
    if (brightness(as(middle)) < brightness(own)) low = middle;
    else high = middle;
  }
  return `rgb(${as(high).map(Math.round).join(",")})`;
}

/** A light as small words: itself where it reads on every one of the grounds,
 *  else drawn towards the shop's ink just far enough. */
export function wordsIn(light: string, ink: string, grounds: readonly string[]): string {
  const [from, to] = [light, ink].map(channels);
  for (let step = 0; step < 1; step += 0.05) {
    const words = `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * step)).join(",")})`;
    if (grounds.every((ground) => contrast(words, ground) >= 4.5)) return words;
  }
  return ink;
}

/** How much of the round lies between two places, the shorter way. */
export function wayBetween(from: number, to: number): number {
  const by = (to - from) / (1 - ROUND);
  return by - Math.round(by);
}

/** The next place on the round, `by` further on; it never stops at white. */
export const roundFrom = (place: number, by: number): number => ROUND + ((((place - ROUND) / (1 - ROUND) + by) % 1) + 1) % 1 * (1 - ROUND);

/** The strip itself. */
export const STRIP = `linear-gradient(90deg,${Array.from({ length: 19 }, (_, i) => lightAt(i / 18)).join(",")})`;
