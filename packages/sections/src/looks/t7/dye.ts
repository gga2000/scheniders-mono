// Dyeing a photographed fabric. The photo is kept as light alone, and a
// colour is laid over it the way cloth takes a dye: almost black deep in the
// folds, itself where the light is even, paler where the light is hard. A
// pale cloth never goes black in its folds; it takes the colour of the room.
// The numbers were read off real photos of a red, a black and an ivory dress
// in one red room.

export type Rgb = readonly [number, number, number];

/** What a cloth looks like in the dark, in even light and in hard light, 0 to 1. */
export interface Dye {
  dark: Rgb;
  even: Rgb;
  bright: Rgb;
}

const BLACK: Rgb = [0, 0, 0];

export function rgbOf(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return BLACK;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** How light a colour is to the eye, 0 to 1. */
export const lightness = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b;

const each = (of: (i: 0 | 1 | 2) => number): Rgb => [of(0), of(1), of(2)];

/** `shade` is the colour a white cloth turns in this room's shade. */
export function dyeOf(hex: string, shade: string): Dye {
  const c = rgbOf(hex);
  const around = rgbOf(shade);
  const most = Math.max(...around, 0.01);
  const pale = lightness(c) ** 2;
  return {
    dark: each((i) => c[i] * (0.08 * (1 - pale) + pale * around[i])),
    even: each((i) => c[i] * (1 - 0.14 * pale * (1 - around[i] / most))),
    bright: each((i) => c[i] + (1 - c[i]) * (0.36 + 0.6 * pale) * (1 - 0.12 * i * (1 - pale))),
  };
}

/** The same cloth inside a drawing: `l` is the photo's light, 0 to 1. The
 *  colour grows stronger before it grows white. */
export const DYED = `vec3 dyed(float l,vec3 d,vec3 e,vec3 b){
  if(l<.62)return mix(d,e,l/.62);
  float t=(l-.62)/.38;
  return mix(min(e*(1.+.45*t),1.),b,pow(t,1.4));
}`;
