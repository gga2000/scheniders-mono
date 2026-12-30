// =====================================================================
// The shelves: every row of pieces hangs from one brass rail
// =====================================================================
// A card paints its own stretch of the rail (`Bay`), and cards that stand
// side by side make one rail across the screen. A garment and a print are
// measured in the width of their hanger (`--w`, `--pw`); `--at` is where the
// hanger hangs, from the side where a line begins.
//
// The home page's shelf has no last row with a hole in it: the products over
// a full row become wide cards, the piece and a woman wearing it beside each
// other. The catalogue keeps one size, since its count follows the shopper's
// filters: there the rail ends in its brass ball after the last piece.
//
// Hangers move like hangers. They settle as their row comes into view, and a
// mouse turns one to show the piece on a woman (`--flip`) or, where she hangs
// beside it already, sets it swinging (`--sway`).
// =====================================================================

import { catalogCss } from "../catalog.css";
import { wideCards } from "../wide-cards";
import { BEAM, brass, CORNER, CUT_OUT, PAPER, RIM, rod, SHADE, shade, TOUCH, WALL } from "./brass";
import { CUT_AT_TWO, lead, priceIn } from "../title-face";
import { paperTags } from "./tags.css";

/** One stretch of the rail with one piece on it (`Bay`). */
export const BAY = `
.t1r-bay{--sx:calc(var(--w)*.075);--sy:calc(var(--w)*.085);--rh:.5rem;--w:120cqw;--pw:97cqw;--at:50%;position:relative;isolation:isolate;display:block;aspect-ratio:1/1.62;container-type:inline-size;overflow:clip}
.t1r-bay[data-cut]{aspect-ratio:1/1.83}
.t1r-bay>.t1r-rod{top:.75rem;inset-inline:0}
.t1r-bay>.t1r-rod::before{inset-inline:-3rem}
.t1r-peg{position:absolute;z-index:1;top:calc(.75rem - var(--w)*.019);inset-inline-start:calc(var(--at) - var(--w)*.31);width:calc(var(--w)*.62);height:calc(var(--w)*1.4);transform-origin:50% 1.9%}
.t1r-worn{display:none;z-index:0}
`;

/** Which cards are wide on a phone, on wider screens, and a shop's only one:
 *  that hangs in the middle of a rail across the wall. */
const { phone: PHONE_BIG, wide: WIDE_BIG, alone: ALONE } = wideCards(".t1r-shelves");

/** The last piece of a row that is not full: the rail ends beside it. */
const CATALOGUE = ".t1r-shelves:not([data-layer=cards])";
/** On a computer the first row of a catalogue hangs whole on the first screen,
 *  its names and prices too: the garments are as long as leaves room for them. */
const LIST = ".t1r-wall:has([data-catalog-rail])";
const FIRST_ROW = `
${LIST}:not(:has(.t1r-dept)){padding-top:2.75rem}
${LIST}:has(.t1r-big):not(:has(.t1r-dept)){padding-top:1.75rem}
${LIST} .t1r-head{padding-bottom:.25rem}
${LIST} .t1r-big{font-size:clamp(3.5rem,5.2vw,7rem)}
${LIST} [data-catalog-tools]{margin-bottom:.25rem}
${CATALOGUE} .t1r-bay:nth-child(n){--w:clamp(16vw,calc((100svh - 17rem - 9vw)/1.45),26.25vw);--pw:min(97cqw,var(--w));aspect-ratio:auto;height:calc(var(--w)*1.51 + .75rem)}
`;
const ENDS = (at: string) => `
${CATALOGUE}>:last-child${at} .t1r-rod{inset-inline-end:1rem}
${CATALOGUE}>:last-child${at} .t1r-rod::after{content:"";position:absolute;top:calc(var(--rh)*-.35);inset-inline-end:calc(var(--rh)*-1.5);width:calc(var(--rh)*1.71);height:calc(var(--rh)*1.7);background:url(/looks/t1/rail-end.webp) 0 0/100% 100%}
[class*=rtl] ${CATALOGUE}>:last-child${at} .t1r-rod::after,[class*=rtl]${CATALOGUE}>:last-child${at} .t1r-rod::after{scale:-1 1}
`;

/** The departments are paper tags. Where the catalogue opens the page they hang
 *  from the rail under the shop's name: over the title on a phone, beside it on
 *  a computer. Elsewhere, and where a computer has more of them than fit there,
 *  every row of tags has a thin rod of its own. */
const TABS = ".t1r-wall [data-catalog-rail]";
const OPENS = "main>div:first-of-type .t1r-wall:has(.t1r-big):has([data-catalog-rail]):not(:has(.t1r-dept))";
const BESIDE = `${OPENS}:not(:has([data-catalog-rail]>:nth-child(7)))`;
const HANGS = "position:absolute;top:0;flex-wrap:nowrap;margin:0;background:none";
const ROW = 5.25;
const DEPARTMENTS = `
${TABS}{--rod:.3125rem;--fall:.375rem;gap:.5rem;margin-top:.75rem;padding-top:1.25rem;background:${rod("0rem")}}
${paperTags(`${TABS} button`)}
${TABS} button{min-height:3.25rem;padding:.9375rem .875rem .25rem!important}
@media (max-width:1023px){
${OPENS}{padding-top:5.5rem}
${OPENS} [data-catalog-rail]{${HANGS};inset-inline:0;padding:.875rem 1rem .75rem}
}
@media (min-width:1024px){
${TABS}{flex:1 0 100%;row-gap:1.25rem;margin-inline:-2rem;padding-inline:2rem;background:${[0, 1, 2, 3, 4].map((row) => rod(`calc(${row * ROW}rem + 1px)`)).join(",")}}
${TABS} button{height:${ROW - 1.25}rem;padding:1.0625rem clamp(.75rem,1.2vw,1.25rem) .3125rem!important;font-size:clamp(1.0625rem,1.4vw,1.75rem)}
${BESIDE}{padding-top:2.25rem}
${BESIDE} [data-catalog-rail]{${HANGS};inset-inline:auto 1.5rem;max-width:50vw;padding:.875rem .5rem .75rem}
${BESIDE} .t1r-big{max-width:46vw}
${BESIDE} [data-catalog-tools]{margin-top:max(-2.75rem,2.75rem - 1.3*clamp(3.5rem,5.2vw,7rem))}
}
`;

/** A wide card without a second photo: one large photo on the rail, and the
 *  words as a column beside its foot. */
const COLUMN = `display:grid;grid-template:none/minmax(0,1fr);align-content:end;align-self:end;z-index:1`;

/** A wide card on a phone: the piece, and a woman wearing it, on one stretch
 *  of the rail across the screen. */
export const wideOnPhone = (card: string) => `
${card}{--price:1.875rem;--room:(100vw - 5.75rem);grid-column:1/-1}
${card} .t1r-bay{--w:65cqw;--pw:64cqw;--at:20.5%;aspect-ratio:1/1.03}
${card} .t1r-worn{display:block;--at:66.5%}
${card} .t1r-card-name{font-size:1.75rem;font-weight:900}
${card}:not([data-worn]){--room:(40vw - 2.25rem);display:grid;grid-template:minmax(0,1fr)/40% minmax(0,1fr)}
${card}:not([data-worn]) .t1r-bay{--pw:60cqw;--at:70%;grid-area:1/1/2/3;aspect-ratio:1/1.02}
${card}:not([data-worn]) .t1r-card-words{grid-area:1/1;${COLUMN};padding-bottom:1.25rem}
${card}:not([data-worn]) .t1r-card-name{line-height:${lead(1.22)}}
${card}:not([data-worn]) .t1r-card-name[data-long]{-webkit-line-clamp:6;font-size:1.1875rem;line-height:1.45}
${card}:not([data-worn]) .t1r-card-plus{grid-row:4;margin-top:.25rem}
`;

/** The closest pieces to a search that finds nothing hang from a rail too. */
const NEAR_ROW = ".t1r-wall [data-search-wish]>div:not(:last-child) ul";
const NEAR = `${NEAR_ROW}>li`;
const NEAR_PIECES = `
${NEAR_ROW}{position:relative;isolation:isolate;margin-top:.25rem}
${NEAR_ROW}::before{content:"";position:absolute;inset:.75rem 0 auto;height:.5rem;background:${brass()};box-shadow:0 1.25rem 1px ${shade(34)}}
${NEAR}:nth-child(n){background:none;container-type:inline-size}
${NEAR}>a{--w:120cqw;--pw:96cqw;position:relative;justify-content:space-between;overflow:visible}
${NEAR}>a>div:first-child{flex:none;width:calc(var(--pw)*.94);aspect-ratio:3/4;margin:calc(.75rem + var(--pw)*.14) auto calc(var(--pw)*.12);overflow:visible;border:${RIM} solid ${PAPER};box-shadow:calc(var(--pw)*.075) calc(var(--pw)*.085) 2px ${shade(40)}}
${NEAR}>a>div:first-child::before{content:"";position:absolute;top:calc(var(--pw)*-.176);left:50%;width:var(--pw);aspect-ratio:1000/176;translate:-50% 0;background:url(/looks/t1/rail-clip.webp) 0 0/100% 100%;filter:${TOUCH}}
${NEAR}>a>div:has(img${CUT_OUT}){width:100%;aspect-ratio:1/1.68;margin:calc(.75rem - var(--w)*.019) 0 0;border:0;box-shadow:none}
${NEAR}>a>div:has(img${CUT_OUT})::before{content:none}
${NEAR} img${CUT_OUT}{object-fit:cover;filter:drop-shadow(calc(var(--w)*.075) calc(var(--w)*.085) 1.5px ${shade(42)})}
${NEAR}>a>span{position:relative;padding-block:.75rem;padding-inline:1rem .5rem}
${NEAR}>a>span>span:first-child{font-family:var(--bk-font-display);font-size:1rem;font-weight:800;line-height:1.4}
${NEAR}>a>span>span+span{font-weight:900}
@media (min-width:1024px){
${NEAR_ROW}::before{box-shadow:0 1.75rem 1px ${shade(34)}}
${NEAR}>a>span{padding-block:1.75rem 1.25rem}
${NEAR}>a>span>span:first-child{font-size:1.375rem}
${NEAR}{--near-price:1.75rem}
}
`;

export const SHELVES = `
section:has(>.t1r-wall){padding:0}
.t1r-wall{${SHADE};--t1-opt:var(--bk-surface-alt);--t1-tab:color-mix(in srgb,var(--bk-ink) 74%,var(--bk-surface));--t1-on:var(--bk-primary);--t1-on-text:var(--bk-on-primary);--t1-more:var(--bk-primary);--t1-on-more:var(--bk-on-primary);--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);position:relative;isolation:isolate;overflow:clip;padding-block:2.5rem 3.5rem;color:var(--bk-ink);${WALL}}
.t1r-wall [data-catalog-grid]>:not(.t1r-shelves){padding-inline:1rem}
${catalogCss(".t1r-wall")}
${DEPARTMENTS}
${NEAR_PIECES}
.t1r-head{padding:0 1rem 1.25rem}
.t1r-big{font-size:clamp(2.75rem,14.4vw,4rem);font-weight:900;line-height:${lead(1.14)};text-wrap:balance}
.t1r-sub{max-width:34rem;font-size:1.0625rem;font-weight:500;line-height:1.6;text-wrap:balance}
.t1r-wall:has(.t1r-dept)::before{content:"";position:absolute;z-index:-1;inset:0 0 auto;height:min(48rem,100%);background:${CORNER("38vw")}}
[data-bk-scheme=dark] .t1r-wall::before{content:"";position:absolute;z-index:-1;inset:0;${BEAM("-9rem", "10rem")}}
[data-bk-scheme=dark] .t1r-wall:has(.t1r-dept)::before{height:auto;inset:0;${BEAM("38vw")}}
.t1r-dept{padding:0 1rem .75rem}
.t1r-dept h1{--fit-max:7rem;font-weight:900;line-height:${lead(1.14)}}
.t1r-shelves{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));row-gap:2.25rem}
.t1r-card{--flip:0deg;--sway:1.6deg;position:relative;display:flex;flex-direction:column;min-width:0}
.t1r-card>.t1r-bay{flex:none}
[data-out] .t1r-hung{opacity:.45}
.t1r-card-words{flex:1;display:grid;grid-template:minmax(0,1fr) auto minmax(2.75rem,auto)/minmax(0,1fr) auto;gap:0 .5rem;padding:.25rem;padding-inline:1rem .5rem}
.t1r-card-name{grid-column:1/-1;unicode-bidi:isolate;font-size:1.1875rem;font-weight:800;line-height:1.4}
.t1r-card-name[data-long]{${CUT_AT_TWO}}
.t1r-card-name::after{content:"";position:absolute;inset:0;z-index:1}
.t1r-card-name:focus-visible{outline:none}
.t1r-card:has(.t1r-card-name:focus-visible){outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1r-card-made{grid-area:2/1/auto/-1;display:flex;flex-wrap:wrap;gap:0 .875rem;height:1.625rem;overflow:hidden}
.t1r-card-made:empty{display:none}
.t1r-card-made>span{flex:none;max-width:100%;display:flex;flex-wrap:wrap;align-items:center;gap:0 .5rem;height:1.625rem;overflow:hidden;font-size:.9375rem;font-weight:600;line-height:1.625rem}
.t1r-card-made s{color:color-mix(in srgb,var(--bk-ink) 66%,var(--bk-surface));font-weight:400;text-decoration-color:var(--bk-danger)}
.t1r-card-made i{width:.875rem;height:.875rem;box-shadow:inset 0 0 0 1px rgb(0 0 0/.22)}
.t1r-card-cost{grid-row:3;align-self:end;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .5rem;min-width:0}
.t1r-card-cost b{color:var(--bk-danger);font-size:.875rem;font-weight:700;line-height:1.5}
.t1r-card .t1r-card-price{${priceIn("var(--room,50vw - 5rem)", "var(--price,1.5rem)", 0.55, 1.25)};font-weight:900;line-height:1.75}
.t1r-card .t1r-card-price small{margin:0;line-height:1}
.t1r-card-plus{position:relative;grid-row:3;align-self:end;width:2.75rem;height:2.75rem}
.t1r-wall>div:has(>.t1r-more){margin-top:3rem}
.t1r-more{display:flex;align-items:center;justify-content:center;gap:.625rem;width:calc(100% - 2rem);min-height:3.5rem!important;background:var(--bk-primary);color:var(--bk-on-primary);font-size:1.375rem;font-weight:900;transition:background-color .15s}
.t1r-more:hover{background:color-mix(in srgb,var(--bk-primary) 88%,var(--bk-on-primary))}
.t1r-more .material-symbols-outlined{font-size:1.75rem}
.t1r-more:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
@media (max-width:767px){
${wideOnPhone(PHONE_BIG)}
${ENDS(":nth-child(odd)")}
}
@media (min-width:768px){
.t1r-wall{padding-block:4.5rem 6rem}
.t1r-wall [data-catalog-grid]>:not(.t1r-shelves){padding-inline:2rem}
.t1r-head{padding:0 2rem 2rem}
.t1r-big{font-size:clamp(3.5rem,7vw,8.5rem)}
.t1r-wall:has(.t1r-dept)::before{background:${CORNER("17vw")}}
[data-bk-scheme=dark] .t1r-wall:has(.t1r-dept)::before{${BEAM("17vw")}}
.t1r-dept{padding:0 2rem 1rem}
.t1r-dept h1{--fit-max:clamp(6rem,11vw,13rem)}
.t1r-shelves{grid-template-columns:repeat(4,minmax(0,1fr));row-gap:3.5rem}
.t1r-shelves .t1r-bay{--w:105cqw;--pw:97cqw;aspect-ratio:1/1.62}
.t1r-card{--price:clamp(1.5rem,2vw,2.75rem);--room:(21vw - 3.15rem)}
.t1r-card-words{padding-inline:clamp(1rem,2.2vw,2.5rem) clamp(.5rem,1.1vw,1.25rem)}
.t1r-card-name{font-size:clamp(1.1875rem,1.65vw,2.25rem)}
.t1r-card-made,.t1r-card-made>span{height:2rem;font-size:clamp(.9375rem,1.15vw,1.5rem);line-height:2rem}
.t1r-card-plus{width:clamp(2.75rem,3.2vw,4rem);height:clamp(2.75rem,3.2vw,4rem)}
${WIDE_BIG}{--room:(36vw - 1.75rem);grid-column:span 2}
${WIDE_BIG} .t1r-bay{--w:52.5cqw;--pw:50cqw;--at:25%;aspect-ratio:1/.81}
${WIDE_BIG} .t1r-worn{display:block;--at:74%}
${WIDE_BIG}:not([data-worn]){--room:(20vw - 2.5rem);display:grid;grid-template:auto minmax(0,1fr)/40% minmax(0,1fr)}
${WIDE_BIG}:not([data-worn])::before{content:"";grid-area:1/1/2/3;aspect-ratio:1/.91}
${WIDE_BIG}:not([data-worn]) .t1r-bay{--pw:59cqw;--at:69%;grid-area:1/1/3/3;aspect-ratio:auto}
${WIDE_BIG}:not([data-worn]) .t1r-card-words{grid-area:1/1/3/2;${COLUMN}}
${WIDE_BIG}:not([data-worn]) .t1r-card-name{font-size:clamp(1.75rem,3.3vw,4.25rem);font-weight:900;line-height:${lead(1.2)}}
${WIDE_BIG}:not([data-worn]) .t1r-card-name[data-long]{-webkit-line-clamp:6;font-size:clamp(1.25rem,1.9vw,2.5rem);line-height:1.45}
${WIDE_BIG}:not([data-worn]) .t1r-card-plus{grid-row:4;margin-top:.5rem}
${ALONE}{grid-column:2/span 2}
${ALONE} .t1r-bay{overflow:visible}
${ALONE} .t1r-rod{inset-inline:-25vw}
.t1r-more{width:auto;min-width:22rem;min-height:4.5rem!important;font-size:1.75rem}
${ENDS(":not(:nth-child(4n))")}
}
@media (min-width:1024px){
${FIRST_ROW}
${WIDE_BIG}[data-worn]{--room:(13.5vw - 1.75rem);display:grid;grid-template:auto minmax(0,1fr)/40% minmax(0,1fr)}
${WIDE_BIG}[data-worn]::before{content:"";grid-area:1/1/2/3;aspect-ratio:1/.81}
${WIDE_BIG}[data-worn] .t1r-bay{--pw:60cqw;grid-area:1/1/3/3;aspect-ratio:auto}
${WIDE_BIG}[data-worn] .t1r-worn{--at:69%}
${WIDE_BIG}[data-worn] .t1r-card-words{grid-area:2/1;z-index:1}
}
@media (min-width:1024px) and (hover:hover){
.t1r-card .t1-swift{position:relative;inset:auto;grid-area:2/1;display:flex;flex-wrap:wrap;height:2.5rem;margin-inline-start:-.5rem;overflow:hidden;background:none;opacity:1;translate:none}
.t1r-card .t1-swift button{flex:none;min-width:2.25rem;height:2.5rem;padding-inline:.5rem;font-size:clamp(.9375rem,1.15vw,1.5rem)}
.t1r-card .t1-swift .material-symbols-outlined{font-size:1.25rem}
.t1r-card:has(.t1-swift) .t1r-card-made{grid-column:2;justify-self:end;height:2.5rem}
.t1r-card:has(.t1-swift) [data-card-sizes]{display:none}
}
@media (min-width:1024px) and (hover:hover) and (prefers-reduced-motion:no-preference){
.t1r-card[data-worn]{--flip:90deg;--sway:0deg;--edge-on:hidden}
${WIDE_BIG}[data-worn]{--flip:0deg;--sway:1.6deg;--edge-on:visible}
.t1r-card .t1r-bay{perspective:70vw;perspective-origin:50% 30%}
.t1r-card .t1r-peg{transition:transform .32s cubic-bezier(.2,1.25,.4,1) .12s,visibility 0s .12s}
.t1r-card .t1r-worn{display:block;visibility:var(--edge-on);transform:rotateY(calc(var(--flip)*-1));transition:transform .14s ease-in,visibility 0s .14s}
.t1r-card:hover .t1r-peg{visibility:var(--edge-on);transform:rotateY(var(--flip));transition:transform .14s ease-in,visibility 0s .14s}
.t1r-card:hover .t1r-worn{visibility:visible;transform:none;transition:transform .36s cubic-bezier(.2,1.25,.4,1) .12s,visibility 0s .12s}
.t1r-card .t1r-hung{transform-origin:50% 1.9%}
.t1r-card:hover .t1r-peg:not(.t1r-worn) .t1r-hung{animation:t1r-sway 1.1s ease-in-out}
}
@keyframes t1r-sway{22%{rotate:var(--sway)}50%{rotate:calc(var(--sway)*-.6)}76%{rotate:calc(var(--sway)*.25)}}
@supports (animation-timeline:view()){
@media (prefers-reduced-motion:no-preference){
[data-store-root]:not([data-bk-motion=reduce]) .t1r-shelves .t1r-peg{animation:t1r-settle linear both;animation-timeline:view();animation-range:entry 0% cover 52%}
[data-store-root]:not([data-bk-motion=reduce]) .t1r-shelves>:nth-child(even) .t1r-peg{--lean:-1}
}
}
@keyframes t1r-settle{0%{rotate:calc(var(--lean,1)*5deg)}42%{rotate:calc(var(--lean,1)*-2.6deg)}74%{rotate:calc(var(--lean,1)*1.1deg)}100%{rotate:0deg}}
`;
