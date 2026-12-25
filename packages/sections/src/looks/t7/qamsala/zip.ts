// The jacket's photos and the zip in them. Both leather photos were made
// with the same zip down their middle, so its numbers are in photo pixels:
// 1536 across the tall one, 2736 across the wide one.

export const PHOTOS = "/example-products/looks/t7_qamsala";

/** From tooth to tooth on one side. The other side stands half of it lower. */
export const PITCH = 46;
/** The strip of teeth: 8 teeth on 512 px, the tape on its left; the line the zip closes on lies at `middle`. */
export const STRIP = { w: 128, h: 512, middle: 107, teeth: 8 };
/** Photo pixels for each pixel of the strip. */
export const STRIP_AT = (PITCH * STRIP.teeth) / STRIP.h;
/** Where the leather begins on each side of the closing line. */
export const LEATHER_FROM = 76;

/** The slider: its two pictures share a width, and its tab swings on `pivot`. */
export const SLIDER = { w: 320, body: 392, tab: 851, pivot: [160, 312], wide: 230 } as const;
/** The part of the body's height above the point where the teeth meet. */
export const MEET = 0.4;
