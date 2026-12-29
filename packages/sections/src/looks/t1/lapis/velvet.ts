// What the jeweller's shop is made of: velvet in hard sun, gold, and the
// shadow that sun throws to the lower right. The velvet files under /looks/t1
// are maps of light, not colour, laid over the shop's own colour, so any
// palette paints them.

const LIGHT = "/looks/t1";

/** Velvet in folds, in the colour `ground`. */
export const velvet = (file: "m" | "d", ground = "var(--bk-surface)") =>
  `background:url(${LIGHT}/velvet-light-${file}.webp) 50%/cover,url(${LIGHT}/velvet-shade-${file}.webp) 50%/cover,${ground};background-blend-mode:color-dodge,multiply`;

/** Velvet that lies flat at the top and falls into folds towards its end. */
export const drape = (file: "m" | "d", flat: string, ground = "var(--bk-surface)") =>
  `background:linear-gradient(${ground} ${flat},transparent),url(${LIGHT}/velvet-light-${file}.webp) 50% 100%/cover,url(${LIGHT}/velvet-shade-${file}.webp) 50% 100%/cover,${ground};background-blend-mode:normal,color-dodge,multiply`;

/** Each file's width for one of its height. */
const SHAPE = { m: 760 / 1351, d: 1600 / 898 };

/** Velvet over the top of a long page, `high` of it, that lies flat from there
 *  on; and flat at its very start too, under a header with a ground of its own. */
export const cloth = (file: "m" | "d", high: string, { ground = "var(--bk-surface)", start = "0px" } = {}) => {
  const place = `50% 0/max(100vw,calc(${high}*${SHAPE[file].toFixed(4)})) auto no-repeat`;
  return `background:linear-gradient(${ground},transparent ${start},transparent calc(${high}*.62),${ground} ${high}),url(${LIGHT}/velvet-light-${file}.webp) ${place},url(${LIGHT}/velvet-shade-${file}.webp) ${place},${ground};background-blend-mode:normal,color-dodge,multiply`;
};

/** The shadow's own colour: the ground's, much deeper. */
export const SHADE = `--shade:color-mix(in srgb,var(--bk-surface) 24%,#000)`;

const shade = (alpha: number) => `color-mix(in srgb,var(--shade) ${alpha}%,transparent)`;

/** The hard shadow of a thick letter or plate, swept from its edge to the
 *  lower right in `steps` steps of `step` each. */
export const swept = (step: string, steps = 5, alpha = 62) =>
  Array.from({ length: steps }, (_, i) => `calc(${step}*${i + 1}) calc(${step}*${((i + 1) * 1.2).toFixed(1)}) 0 ${shade(alpha - i * 4)}`).join();

/** The shadow a sunk place's upper left wall throws into it, `depth` long,
 *  and the light its lower right edge catches. */
export const sunk = (depth: string) =>
  `inset ${depth} calc(${depth}*1.2) 0 ${shade(58)},inset -1px -1px 0 color-mix(in srgb,var(--bk-ink) 26%,transparent)`;

/** A place sunk into the velvet for one piece, and the wall around it. A layer
 *  over what lies there draws the wall's shadow, `--deep` long. */
export const WELL = "border-radius:min(var(--bk-radius-input,0px),.625rem);background:var(--bk-surface-alt)";
export const WALL = `content:"";position:absolute;inset:0;z-index:1;border-radius:inherit;box-shadow:${sunk("var(--deep)")};pointer-events:none`;

/** Our own example photos: the piece alone, with no background. */
export const CUT_OUT = ':is([src*="t1_lapis%2Fp"],[src*="t1_lapis/p"])';

/** Polished gold (the shop's main colour) in light from the upper left. */
export const GOLD = `linear-gradient(135deg,color-mix(in srgb,var(--bk-primary) 45%,#fff),var(--bk-primary) 32%,color-mix(in srgb,var(--bk-primary) 58%,#2a1600) 72%,var(--bk-primary))`;
