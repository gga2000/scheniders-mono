// The bear, in parts: one head for every outfit, and under it the body in
// its clothes. All of them were photographed from the same place, so a part
// lies where the numbers here say, in hundredths of the bear's own box.

export const PHOTOS = "/example-products/looks/t7_shibr";

/** The box the numbers are measured in, in pixels of the photograph. */
const BOX = { x: 196, y: 300, w: 1360, h: 1870 };

export const BEAR_SHAPE = `${BOX.w}/${BOX.h}`;

export const OUTFITS = ["play", "rain", "eid", "party", "sleep"] as const;
export type Outfit = (typeof OUTFITS)[number];

export interface Part {
  file: string;
  /** The picture's own size. */
  w: number;
  h: number;
  /** Where it lies on the bear. */
  at: { left: string; top: string; width: string };
}

const part = (file: string, w: number, h: number, [x0, y0, x1]: [number, number, number]): Part => ({
  file: `${PHOTOS}/${file}.webp`,
  w,
  h,
  at: {
    left: `${(((x0 - BOX.x) / BOX.w) * 100).toFixed(2)}%`,
    top: `${(((y0 - BOX.y) / BOX.h) * 100).toFixed(2)}%`,
    width: `${(((x1 - x0) / BOX.w) * 100).toFixed(2)}%`,
  },
});

export const HEAD = part("bear-head", 626, 443, [413, 304, 1361]);
export const LAUGH = part("bear-laugh", 337, 277, [630, 565, 1140]);
export const BLINK = part("bear-blink", 280, 86, [675, 596, 1100]);
/** His eyes close for a moment, now and then. For every place he stands in. */
export const BLINKS = `@keyframes bear-blink{0%,96.5%,100%{opacity:0}97.4%,99.2%{opacity:1}}
.bear-blink{animation:bear-blink 4.7s linear infinite}
@media (prefers-reduced-motion:reduce){.bear-blink{animation:none}}`;
export const BOW = part("bear-bow", 165, 136, [531, 297, 781]);
export const BODY: Record<Outfit, Part> = {
  play: part("bear-play", 898, 917, [196, 780, 1556]),
  rain: part("bear-rain", 898, 917, [196, 780, 1556]),
  eid: part("bear-eid", 898, 917, [196, 780, 1556]),
  party: part("bear-party", 898, 917, [196, 780, 1556]),
  sleep: part("bear-sleep", 898, 917, [196, 780, 1556]),
};

/** The shadow he throws: the box itself, blurred past its edges. */
export const SHADE = { file: "bear-shade.webp", w: 320, h: 422, at: { left: "-8.82%", top: "-6.42%", width: "117.65%" } };

/** Where the head turns on the body, and where the feet stand. */
export const NECK = `${(((868 - BOX.x) / BOX.w) * 100).toFixed(2)}% ${(((950 - BOX.y) / BOX.h) * 100).toFixed(2)}%`;
export const FEET = "49.4% 98.2%";
