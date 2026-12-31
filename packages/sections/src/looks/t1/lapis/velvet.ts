// What the jeweller's shop is made of: velvet in hard sun, gold, and the
// shadow that sun throws to the lower right. The velvet files under /looks/t1
// are maps of light, not colour, laid over the shop's own colour, so any
// palette paints them.

const LIGHT = "/looks/t1";

/** Light cloth in the same sun has shallow folds and soft shadows. In a shop
 *  with a light ground this lays a veil of it over the folds, and names the
 *  shadow and the ink that go with it. Its plates are dark with light letters,
 *  so what is cut into them has its shadow above. */
export const LIT =
  "[data-store-root][data-bk-scheme=light]{--veil:color-mix(in srgb,var(--bk-surface) 72%,transparent);--lit-shade:color-mix(in srgb,var(--bk-ink) 46%,var(--bk-surface));--lit-print:var(--bk-ink);--lit-cut:0 -1px 0 color-mix(in srgb,var(--bk-primary) 66%,#000)}";

const VEIL = "linear-gradient(var(--veil,transparent) 0 0)";

/** Velvet in folds, in the colour `ground`. */
export const velvet = (file: "m" | "d", ground = "var(--bk-surface)") =>
  `background:${VEIL},url(${LIGHT}/velvet-light-${file}.webp) 50%/cover,url(${LIGHT}/velvet-shade-${file}.webp) 50%/cover,${ground};background-blend-mode:normal,color-dodge,multiply`;

/** Velvet that lies flat at the top and falls into folds towards its end. */
export const drape = (file: "m" | "d", flat: string, ground = "var(--bk-surface)") =>
  `background:linear-gradient(${ground} ${flat},transparent),${VEIL},url(${LIGHT}/velvet-light-${file}.webp) 50% 100%/cover,url(${LIGHT}/velvet-shade-${file}.webp) 50% 100%/cover,${ground};background-blend-mode:normal,normal,color-dodge,multiply`;

/** Each file's width for one of its height. */
const SHAPE = { m: 760 / 1351, d: 1600 / 898 };

interface Flat {
  /** The cloth's colour. */
  ground?: string;
  /** Its colour at the very start, where it lies flat under a header with a
   *  ground of its own, and falls into folds over the first `start` of it. */
  top?: string;
  start?: string;
  /** Its shade where it lies flat, which leaves again at the end of the page,
   *  over the last `last` of it. */
  flat?: string;
  last?: string;
}

/** Velvet over the top of a long page, `high` of it, that lies flat from there
 *  on. */
export const cloth = (file: "m" | "d", high: string, { ground = "var(--bk-surface)", top = ground, start = "0px", flat = ground, last = "0px" }: Flat = {}) => {
  const place = `50% 0/max(100vw,calc(${high}*${SHAPE[file].toFixed(4)})) auto no-repeat`;
  return `background:linear-gradient(${top},transparent ${start},transparent calc(${high}*.62),${flat} ${high},${flat} calc(100% - ${last}),${ground}),${VEIL},url(${LIGHT}/velvet-light-${file}.webp) ${place},url(${LIGHT}/velvet-shade-${file}.webp) ${place},${ground};background-blend-mode:normal,normal,color-dodge,multiply`;
};

/** The shadow's own colour: the ground's, much deeper. */
export const SHADE = `--shade:var(--lit-shade,color-mix(in srgb,var(--bk-surface) 24%,#000))`;

const shade = (alpha: number) => `color-mix(in srgb,var(--shade) ${alpha}%,transparent)`;

/** The hard shadow of a thick letter or plate, swept from its edge to the
 *  lower right in `steps` steps of `step` each. */
export const swept = (step: string, steps = 5, alpha = 62) =>
  Array.from({ length: steps }, (_, i) => `calc(${step}*${i + 1}) calc(${step}*${((i + 1) * 1.2).toFixed(1)}) 0 ${shade(alpha - (i * 20) / steps)}`).join();
/** The same for a word that may be as wide as the screen, `reach` long: in steps
 *  too fine to be seen on its slanted strokes. */
export const sweptWide = (reach: number) => swept(`${+(reach / 12).toFixed(5)}em`, 12);

/** The light an edge catches. */
export const EDGE = "color-mix(in srgb,var(--bk-ink) 26%,transparent)";
/** The shadow a sunk place's upper left wall throws into it, `depth` long,
 *  and the light its lower right edge catches. A part of the place below its
 *  upper wall has `top` 0. */
export const sunk = (depth: string, top = `calc(${depth}*1.2)`) => `inset ${depth} ${top} 0 ${shade(58)},inset -1px -1px 0 ${EDGE}`;

/** A place sunk into the velvet for one piece, and the wall around it. A layer
 *  over what lies there draws the wall's shadow, `--deep` long. */
export const WELL = "border-radius:min(var(--bk-radius-input,0px),.625rem);background:var(--bk-surface-alt)";
export const WALL = `content:"";position:absolute;inset:0;z-index:1;border-radius:inherit;box-shadow:${sunk("var(--deep)")};pointer-events:none`;

/** Our own example photos: the piece alone, with no background. */
export const CUT_OUT = ':is([src*="t1_lapis%2Fp"],[src*="t1_lapis/p"])';

/** Polished gold (the shop's main colour) in light from the upper left. */
export const GOLD = `linear-gradient(135deg,color-mix(in srgb,var(--bk-primary) 45%,#fff),var(--bk-primary) 32%,color-mix(in srgb,var(--bk-primary) 58%,#2a1600) 72%,var(--bk-primary))`;
/** The same on a plate as small as a word, which stays light enough to read. */
export const PLATE = `linear-gradient(135deg,color-mix(in srgb,var(--bk-primary) 48%,#fff),var(--bk-primary) 42%,color-mix(in srgb,var(--bk-primary) 84%,#2a1600) 80%,var(--bk-primary))`;
/** A name cut into the gold. */
export const ENGRAVED =
  "color:color-mix(in srgb,var(--bk-on-primary) 92%,var(--bk-primary));font-weight:900;text-shadow:var(--lit-cut,0 1px 0 color-mix(in srgb,var(--bk-primary) 60%,#fff))";
