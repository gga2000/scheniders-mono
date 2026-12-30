// What the abaya shop is made of: one plaster wall in hard sun from the upper
// left, and brass. Brass is brass in every palette, like the hangers in the
// photos.

import { flat, SHADE, shade, TILE } from "../plaster";

export { flat, SHADE, shade, TILE };

/** The wall. The look's own shop lays one under the whole page and tells its
 *  parts to be see-through (`--t1r-tile`, `--t1r-ground`); a part placed in
 *  another shop brings its own. */
export const WALL =
  `background:var(--t1r-tile,${TILE}) 0 0/56rem var(--t1r-ground,var(--bk-surface));background-blend-mode:hard-light`;

/** The shade of something outside the picture, in the wall's upper left. */
export const CORNER = (reach: string) => `linear-gradient(118deg,${shade(30)} ${reach},transparent calc(${reach} + .6rem))`;

/** The same wall where the sun falls on it in a dark shop. Black cloth would
 *  vanish there, so the light comes in over a corner (`from`) or rises from
 *  the part's own edge (`rise`), and fades before the part ends. Laid as a
 *  layer under what hangs. */
export const BEAM = (from: string, rise = "0rem") => {
  const mask = `linear-gradient(118deg,transparent ${from},#000 calc(${from} + .6rem)),linear-gradient(transparent,#000 ${rise},#000 calc(100% - 12rem),transparent)`;
  return `background:${TILE} 0 0/56rem color-mix(in srgb,var(--bk-surface) 66%,var(--bk-ink));background-blend-mode:hard-light;-webkit-mask-image:${mask};-webkit-mask-composite:source-in;mask-image:${mask};mask-composite:intersect`;
};

/** Round, polished brass: the sky along its upper edge, the sun in one hard
 *  line, the dark of the room, and the floor's light from below. */
export const brass = (to = "to bottom") =>
  `linear-gradient(${to},#d9c08f 0,#dcbc7c 8%,#75684a 16%,#b3ab7e 22%,#fffdf0 28%,#b5a877 34%,#7d6a42 40%,#54451f 47%,#3a2f12 54%,#46350f 59%,#9f7838 65%,#a67b3d 72%,#9b7234 79%,#b58d4d 87%,#d0ae70 93%,#6b5733)`;

/** The rail behind a whole row, and its soft shadow on the wall (`--fall`
 *  below it), as layers of a background. `--rod` is how thick it is. */
export const rod = (at: string) =>
  `${brass()} 0 ${at}/100% var(--rod,.5rem) no-repeat,linear-gradient(transparent,${shade(38)} 32%,${shade(38)} 68%,transparent) 0 calc(${at} + var(--fall) - var(--rod,.5rem)*.25)/100% calc(var(--rod,.5rem)*1.5) no-repeat`;

/** The brass ball such a rail ends in, at the side its row begins, and the
 *  ball's own shadow. `--turn` is `none` in a shop read from the right. */
export const END = (at: string) =>
  `content:"";position:absolute;top:calc(${at} - var(--rod,.5rem)*.35);inset-inline-start:calc(var(--rod,.5rem)*-1.5);width:calc(var(--rod,.5rem)*1.71);height:calc(var(--rod,.5rem)*1.7);background:url(/looks/t1/rail-end.webp) 0 0/100% 100%;scale:var(--turn,-1 1);filter:drop-shadow(0 var(--fall) 1.5px ${shade(38)});pointer-events:none`;

/** The look's own garments, cut out of their photos with their hangers. */
export const CUT_OUT = ':is([src*="t1_rail%2Fp"],[src*="t1_rail/p"])';

/** The other thing that hangs here is paper: prints, tags on strings and the
 *  sheets a shop writes on. Paper is paper in every palette, so what stands
 *  on it has an ink of its own. */
export const PAPER = "#fdfdf8";
export const ON_PAPER = `--bk-ink:#22270f;--bk-ink-soft:#3f4529;--bk-ink-faint:#5a6041;--bk-surface:${PAPER};--bk-surface-alt:#eef0e2;--bk-divider:rgb(34 39 15/.24);--bk-primary-text:#22270f;--bk-primary-display:#22270f;--bk-success:#2c5a1d;--bk-success-text:#2c5a1d;--bk-ink-on-success:#fff;--bk-danger:#a02a14;--bk-danger-text:#a02a14;--bk-focus-ring:#22270f;--bk-scheme:light;color-scheme:light;color:#22270f`;

/** A sheet of paper held to the rail by two brass clips, with its shadow on the
 *  wall. `--edge` is how far it keeps from the sides, `--leaf` how far down it
 *  begins, `--g` how long a clip is that fits the rail. */
const SIZE = "calc(100% - var(--edge)*2) calc(100% - var(--leaf) - 1rem) no-repeat";
export const ON_RAIL =
  "--rail:.75rem;--fall:1.25rem;--rod:.5rem;--g:calc(var(--rod)*6.9);--leaf:calc(var(--rail) + var(--rod)*1.125)";
export const LEAF = `${flat(PAPER)} var(--edge) var(--leaf)/${SIZE},${flat(shade(40))} calc(var(--edge) + .75rem) calc(var(--leaf) + .875rem)/${SIZE}`;
export const SHEET = `background:${LEAF},${rod("var(--rail)")}`;
const GRIP = "url(/looks/t1/rail-grip.webp)";
export const CLIPS = `top:calc(var(--rail) + var(--rod)*.5 - var(--g)*.44);inset-inline:calc(var(--edge) + 1.25rem);height:var(--g);background:${GRIP} 0 0/auto 100% no-repeat,${GRIP} 100% 0/auto 100% no-repeat;filter:drop-shadow(1.5px 2px 1px rgb(20 24 8/.45));pointer-events:none`;

/** Everything is measured in widths of the hanger photo (`--w`): how far a
 *  shadow falls, and how thick the rail is. */
export const CAST = "--sx:calc(var(--w)*.075);--sy:calc(var(--w)*.085);--rh:calc(var(--w)*.045)";
export const cast = (soft: string, alpha = 42) => `drop-shadow(var(--sx) var(--sy) ${soft} ${shade(alpha)})`;

/** A print on the clips of a hanger, `--pw` wide: its rim of paper, the shadow
 *  the clips throw on the paper they hold, and the one shadow all of it throws
 *  on the wall behind. */
export const RIM = "calc(var(--pw)*.02)";
export const TOUCH = "drop-shadow(calc(var(--pw)*.005) calc(var(--pw)*.009) 1px rgb(20 24 8/.42))";
export const CLIPPED =
  'content:"";position:absolute;z-index:-1;top:0;left:50%;width:var(--pw);height:calc(var(--pw)*1.4093);translate:calc(-50% + var(--pw)*.075) calc(var(--pw)*.085);background:url(/looks/t1/rail-clip.webp) 0 0/100% auto no-repeat,linear-gradient(#000,#000) 50% 100%/94% calc(var(--pw)*1.2533) no-repeat;filter:brightness(0) blur(1.5px);opacity:.32;pointer-events:none';

/** The hanger's part of that shadow alone, ready made, as a layer of the wall
 *  behind a sheet: `top` is where the hanger itself begins, in the middle. Its
 *  picture has room round it for the soft edge. */
export const HOOK_SHADE = (top: string) =>
  `url(/looks/t1/rail-clip-shade.webp) calc(50% + var(--pw)*.075) calc(${top} + var(--pw)*.055)/calc(var(--pw)*1.06) auto no-repeat`;

/** The rail itself, with its shadow on the wall. The `i` in it is the brass
 *  ball it ends in; `data-end` says at which side. */
export const ROD = `
.t1r-rod{position:absolute;height:var(--rh);background:${brass()}}
.t1r-rod::before{content:"";position:absolute;z-index:-1;inset:0;transform:translate(var(--sx),var(--sy));background:${shade(40)};filter:blur(1px)}
.t1r-rod>i{position:absolute;top:calc(var(--rh)*-.35);right:calc(var(--rh)*-1.5);width:calc(var(--rh)*1.71);height:calc(var(--rh)*1.7);background:url(/looks/t1/rail-end.webp) 0 0/100% 100%;filter:${cast("1px")}}
.t1r-rod>i[data-end=left]{right:auto;left:calc(var(--rh)*-1.5);scale:-1 1;filter:drop-shadow(calc(var(--sx)*-1) var(--sy) 1px ${shade(42)})}
`;
