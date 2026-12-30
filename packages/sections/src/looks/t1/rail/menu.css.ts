// The menu: the shop's own wall with every department hung on it. On a phone a
// rail runs over each of them, on a computer one rail runs over them all and on
// over the links beside them, and each name stands under its garment. A shop's
// own photo hangs from two clips, as everywhere in this shop.

import { CLIPS, CUT_OUT, PAPER, rod, SHADE, shade, TILE } from "./brass";
import { lead } from "../title-face";

const BOX = ".t1-head .t1-menu";
const ROOMS = ".t1-head .t1-menu-rooms";
const WORD = ".t1-head .t1-menu-word";
const PHOTO = ".t1-head .t1-menu-photo";
const CUT = `${PHOTO}:has(${CUT_OUT})`;
const OWN = `${PHOTO}:not(:has(${CUT_OUT}))`;
/** The links under the departments, and those of a shop that has none. */
const LINKS = ".t1-head .t1-menu-links";
const ALONE = `${LINKS}:only-of-type`;

const PLASTER = `${TILE} 0 0/56rem`;
const RAIL = rod("var(--rail)");
/** One size for all the names: from the longest, and from the lines they take. */
const ONE_SIZE = (most: string, tall: string, wide: string) =>
  `--fit-max:min(${most},(${tall})/var(--lines)/${lead(1.16)},(${wide})/(var(--longest)*.46*var(--bk-display-wide,1.15)))`;

export const MENU = `
.t1-head{--menu:${PLASTER} var(--bk-surface);--on-menu:var(--bk-ink)}
.t1-head[data-open]::before{background-blend-mode:hard-light;box-shadow:none}
${BOX}{${SHADE};--lines:1;--rail:.625rem;--rod:.3125rem;--fall:.5rem;--g:calc(var(--rod)*6.4);--leaf:calc(var(--rail) + var(--rod)*1.125);--lit:var(--bk-surface);background:${PLASTER} var(--lit);background-blend-mode:hard-light}
${BOX}:has(.fit+.fit){--lines:2}
[data-bk-scheme=dark] ${BOX}{--lit:color-mix(in srgb,var(--bk-surface) 66%,var(--bk-ink))}
${ROOMS}>li{background:${RAIL}}
${ROOMS} a{align-items:stretch}
${WORD}{${ONE_SIZE("3.75rem", "min(11rem,(100dvh - 11rem)/var(--n)) - 2rem", "54vw")};padding-top:calc(var(--leaf) + .25rem)}
${PHOTO}{background:none;overflow:visible}
${CUT}{width:42%}
${PHOTO} ${CUT_OUT}{padding:calc(var(--rail) - .0625rem) 0 .875rem;object-fit:contain;object-position:50% 0;transform-origin:50% var(--rail);filter:drop-shadow(var(--fall) calc(var(--fall)*1.2) 1px ${shade(42)})}
${OWN}{width:auto;height:auto;aspect-ratio:1;margin:var(--leaf) 1.25rem 1.125rem .75rem;border:.1875rem solid ${PAPER};box-shadow:var(--fall) calc(var(--fall)*1.2) 1px ${shade(42)}}
${OWN}::after{content:"";position:absolute;${CLIPS};top:calc(var(--rod)*-.625 - var(--g)*.44);inset-inline:.375rem}
.t1-head .t1-menu-rooms:not([data-few])+.t1-menu-links{display:flex;flex-wrap:wrap;gap:0 1.625rem;padding:.625rem 1rem 0}
.t1-head .t1-menu-rooms:not([data-few])+.t1-menu-links a{min-height:2.75rem;padding:0;font-size:1.125rem}
${ALONE}{padding-top:calc(var(--leaf) + 1.5rem);background:${RAIL}}
@media (min-width:1024px){
${BOX}{--rail:1.25rem;--rod:.5rem;--fall:.875rem;--band:clamp(6.5rem,20svh,11rem);background:${RAIL},${PLASTER} var(--lit);background-blend-mode:normal,normal,hard-light;box-shadow:0 .75rem 1.5rem -.5rem ${shade(40)}}
${ROOMS}>li,${ALONE}{background:none}
${WORD}{--band:inherit;${ONE_SIZE("4.5rem", "var(--band) - 1.75rem", "(100vw - 20rem)/var(--n) - 1.5rem")};align-content:start;padding:0 .75rem;text-align:center}
${CUT}{width:auto;height:min(48svh,28rem)}
${PHOTO} ${CUT_OUT}{padding-bottom:1.5rem}
${OWN}{height:min(calc(46svh - var(--leaf)),24rem);max-width:calc(100% - 3rem);aspect-ratio:4/5;margin:var(--leaf) auto 1.5rem}
${OWN}::after{inset-inline:1rem}
.t1-head .t1-menu-links,.t1-head .t1-menu-rooms:not([data-few])+.t1-menu-links{display:block;padding:calc(var(--leaf) + 1.5rem) 0 0}
.t1-head .t1-menu-links a,.t1-head .t1-menu-rooms:not([data-few])+.t1-menu-links a{min-height:3.5rem;padding-inline:2rem;font-size:1.5rem}
}
@media (min-width:1024px) and (hover:hover){.t1-head .t1-menu-rooms a:hover img{scale:1}${ROOMS} a:hover ${CUT_OUT}{rotate:3.5deg}}
@media (min-width:1024px) and (prefers-reduced-motion:no-preference){${PHOTO} ${CUT_OUT}{transition:rotate .7s cubic-bezier(.3,1.6,.5,1)}}
`;
