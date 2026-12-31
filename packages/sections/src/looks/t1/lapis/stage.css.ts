// =====================================================================
// A product's page of the Lapis look
// =====================================================================
// One cloth from under the header down: the piece, its price and its sizes
// lie on the same velvet, and the glass in the corner beside them. The copy
// seen through the glass lays the same cloth at the same place; `--dark` is
// how far its folds reach.
//
// Under the piece lies its paper. What the shop wrote about it, and how it is
// paid, delivered and returned, stands there in full, line by line like on
// the receipts: nothing waits behind a press. On a computer the price, the
// sizes and the button lie together beside the piece, and the paper beside
// its next photo, which is set into the cloth.
// =====================================================================

import { HEARD_ONLY } from "../page-parts";
import { lead } from "../title-face";
import { ON_PAPER, PAPER, SHEET } from "./paper";
import { cloth, ENGRAVED, GOLD, PLATE, sunk, swept, sweptWide, velvet, WALL, WELL } from "./velvet";

const P = ".t1s[data-piece-stage=lapis]";
const FIRST = `${P} .t1s-cell:first-child`;
/** The photos under the first screen of a computer. One beside a long paper
 *  stays in sight while it is read. */
const NEXT = `${P} .t1s-cell:not(:first-child)`;
const WORDS = `${P} .t1s-side>.t1s-words`;
const ROWS = `${WORDS}>.t1s-facts`;
/** In a shop with a light ground the cloth under the paper is a shade darker,
 *  or white paper would melt into white velvet. */
const UNDER = { flat: "var(--cloth,var(--bk-surface))", last: "var(--last,0px)" };
/** The paper without a photo beside it. */
const ALONE = `${WORDS}:not([data-odd]+*)`;

/** The choices of one question that take two rows on a phone, or one of photos. */
const TWO_ROWS = ":is(.t1-opts:not([data-wide])>:nth-child(7),.t1-opts[data-wide]>:nth-child(4),.t1s-colours>:nth-child(5),[data-pictured])";

/** How much of the panel a phone's first screen keeps free under the photo:
 *  what is said there, line by line, down to the sizes. Without any, the
 *  paper's edge looks out. */
const FREE = `
${P}.t1s{--peek:calc(.625rem + var(--named,0rem) + var(--offer,0rem) + var(--made,0rem) + var(--asked,3.25rem))}
${P}:has([data-print]){--named:clamp(2.75rem,var(--letters) * .08rem + 1.25rem,9rem)}
${P}:has(.t1s-top s){--offer:2.5rem}
${P}:has(.t1s-made){--made:1.875rem}
${P}[data-asks]{--asked:7.25rem}
${P}:has(.t1s-ask:first-child ${TWO_ROWS}){--asked:10.875rem}
`;

const PIECE = `
${P}{--dark:100svh;--line:${lead(1.22)};--t1-r:var(--bk-radius-input);--t1-opt:color-mix(in srgb,var(--bk-surface-alt) 70%,var(--bk-surface));--t1-on:var(--bk-primary);--t1-on-text:var(--bk-on-primary);--t1-sheet:var(--bk-surface-alt);--t1-photo:var(--bk-surface);--t1s-mark:color-mix(in srgb,var(--bk-ink) 45%,transparent);${cloth("m", "var(--dark)", UNDER)}}
[data-bk-scheme=light] ${P}{--cloth:color-mix(in srgb,var(--bk-ink) 11%,var(--bk-surface));--last:5rem}
${P} .t1s-cell:is([data-cut],[data-bare]){container-type:size}
${P} .t1s-poster{--fit-max:calc(21cqh / var(--line));color:var(--bk-primary-display,var(--bk-primary));font-weight:900;text-align:center}
${P} [data-wide] .t1s-poster{--fit-max:calc((100cqh - 57cqw) / var(--rows) / var(--line))}
${P} .t1s-poster .fit{line-height:var(--line)}
${P} .t1s-photos>dialog{${velvet("m")}}
${P} .t1s-poster .fit>span>span{text-shadow:${sweptWide(0.0475)}}
${P} [data-print] .t1s-poster{display:none}
${P} [data-bare] .t1s-poster{--D:min(74cqw,100cqh - 2.5rem);--line:${lead(1.24)};--fit-max:calc(var(--D) * .62 / var(--stack) / var(--line));position:absolute;inset:var(--over,0px) 0 0;display:grid;align-content:center;width:var(--D);height:var(--D);margin:auto;padding:0 calc(var(--D) * .17);border-radius:50%;background:${GOLD};box-shadow:${swept(".25rem", 6, 60)};${ENGRAVED}}
${P} [data-bare] .t1s-poster .fit>span>span{text-shadow:inherit}
${P} [data-bare] .t1s-poster-lines{display:none}
${P} [data-bare] .t1s-poster-stack{display:block}
${P} [data-cut]>.t1s-photo{margin-block:-.5rem .25rem}
${P} .t1s-marks{z-index:4;justify-content:center;pointer-events:none}
${P} .t1s-marks button{flex:0 1 2.75rem;padding:0 .1875rem .75rem;pointer-events:auto}
${P} .t1s-marks i{height:.25rem;border-radius:1rem}
`;

const BUYING = `
${P} .t1s-price{color:var(--bk-primary-display,var(--bk-primary));font-weight:700}
${P} .t1s-price s{color:var(--bk-ink)}
${P} :is(.t1s-saved,.t1s-left){color:var(--bk-danger);font-weight:700}
.t1s-made{display:flex;flex-wrap:wrap;align-items:center;gap:.375rem .875rem;font-size:1rem;font-weight:500;line-height:1.6}
[data-detail=karat]{padding:.0625rem .625rem;border-radius:.1875rem;background:${PLATE};${ENGRAVED};font-weight:800;box-shadow:${swept(".0625rem", 3, 56)}}
${P} .t1-opt{box-shadow:${sunk(".1875rem")};transition:background-color .15s,color .15s,box-shadow .15s}
${P} .t1-opt[aria-pressed=true]{background:${GOLD};box-shadow:${swept(".0625rem", 4, 56)}}
${P} .t1-opt:disabled{box-shadow:none;background:none;color:color-mix(in srgb,var(--bk-ink) 72%,var(--bk-surface))}
${P} .t1s-colours{gap:.375rem}
${P} .t1s-bar .t1-go{--beside:8.75rem;--say:1.0625rem;--price:1.3125rem;min-height:3.25rem;padding-block:.25rem;border-radius:var(--t1-r);font-weight:700}
${P} .t1s-bar .t1-go bdi{font-weight:700}
@media (max-width:339px){${P} .t1s-bar .t1-go{--beside:6.625rem;--say:.9375rem;padding-inline:.75rem .625rem}}
${P} .t1s-bar .t1-go:hover{background:color-mix(in srgb,var(--bk-primary) 88%,#fff)}
${P} .t1s-bar .t1-go:disabled{background:color-mix(in srgb,var(--bk-ink) 16%,var(--bk-surface));color:var(--bk-ink)}
${P} .t1s-bar .t1-go:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px}
${P} .t1s-bar .t1s-wa{width:3.25rem;padding:0;border-radius:var(--t1-r);background:color-mix(in srgb,var(--bk-ink) 16%,var(--bk-surface));color:var(--bk-ink)}
`;

const PRINTED = `
${P}{${PAPER}}
[data-bk-scheme=dark] ${P}{--hole:color-mix(in srgb,var(--bk-surface) 52%,#000)}
${WORDS}{container:t1l-paper/inline-size;margin:0 .5rem calc(2.5rem + var(--last,0px) * .6);padding:2.5rem 1.25rem 1.75rem;${ON_PAPER};${SHEET}}
${WORDS}>.sr-only+*{margin-top:0}
${WORDS}>h2:not(.sr-only){font-size:clamp(1.75rem,8vw,2.25rem);font-weight:900;line-height:1.35}
${WORDS}>.t1s-lead{font-size:1.375rem;line-height:1.6}
${WORDS}>.t1s-text{font-size:1rem;line-height:1.8}
${ROWS}{grid-template-columns:fit-content(7.5em) minmax(0,1fr);gap:.875em 1.25em}
${ROWS}>div{grid-column:1/-1;display:grid;grid-template-columns:subgrid;align-items:baseline}
${ROWS}>div>dt{font-size:1em;font-weight:700;line-height:1.7}
${ROWS}>div>dd{font-size:1em;font-weight:500;line-height:1.7;white-space:pre-line}
${P}[class*="direction:ltr"] .t1s-facts>div>*{text-align:left}
${ROWS}>:not([data-term])+[data-term]{margin-top:.5em;padding-top:1.25em;border-top:1px solid var(--bk-divider)}
${ROWS}>[data-long]>*{grid-column:1/-1}
@container t1l-paper (max-width:17.5rem){${ROWS}>div>*{grid-column:1/-1}}
`;

const GLASS = `
.t1l-over{--R:21cqw;--rest:.64;--in:calc(var(--R) * .9);--lx:var(--in);--ay:calc(100cqh - var(--R) * 1.4);position:absolute;inset:0;z-index:3;container-type:size;overflow-x:clip;clip-path:inset(0 0 -4rem);pointer-events:none}
.t1l-over[data-ltr]{--lx:calc(100cqw - var(--in))}
.t1l-over>i{position:absolute}
.t1l-over-room{inset:calc(var(--over,0px) + var(--R) * .5) calc(var(--R) * .4) calc(var(--R) * .6)}
.t1l-over-home{left:var(--lx);top:var(--ay)}
.t1l-over .t1l-lens{touch-action:none}
.t1l-over .t1l-lens[data-shows]{touch-action:pan-y}
.t1l-over :is(.t1l-lens,.t1l-copy){animation:none}
.t1l-over .t1l-copy{overflow:hidden}
.t1l-over .t1l-copy::before{content:"";position:absolute;inset:0;z-index:-1;${cloth("m", "var(--dark)", { flat: UNDER.flat })}}
.t1l-over .t1s-track{height:100cqh!important;overflow:hidden;scroll-snap-type:none}
.t1l-over .t1l-lens-in{scale:var(--rest)}
.t1l-over .t1l-lens-shade{scale:var(--rest);transition:translate .3s cubic-bezier(.3,1.4,.5,1),scale .3s cubic-bezier(.3,1.4,.5,1)}
.t1l-over :is([data-glass=held],[data-glass=laid]) :is(.t1l-lens-in,.t1l-lens-shade){scale:1}
.t1l-over .t1l-open{pointer-events:auto}
.t1l-over .t1l-grip{pointer-events:auto}
.t1l-over .t1l-open:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
`;

const PHONE = `
@media (max-width:1023px){
${P} .t1s-track{height:calc(clamp(82vw,calc(100svh - var(--t1-promo,0px) - var(--top) - var(--bar) - var(--peek)),133.4vw) + var(--over,0px))}
${P} .t1s-poster-lines{display:block;padding:.25rem 1rem 0}
${P} .t1s-poster-stack{display:none}
${P} .t1s-say{padding:.625rem 1rem 1.5rem}
${P} .t1s-sign{display:none}
${P}:not(:has([data-print])) .t1s-name{${HEARD_ONLY}}
${P}[data-poster] .t1s-top{display:block}
${P}[data-poster] .t1s-name{padding:0;color:var(--bk-primary-display,var(--bk-primary));font-family:var(--bk-font-display);font-size:clamp(1.5rem,8.4vw * min(1,16 / var(--letters)),2.5rem);font-weight:900;line-height:1.35;text-shadow:${swept(".016em")}}
${P}[data-poster] .t1s-price{flex-direction:row;align-items:baseline;font-size:1.75rem;line-height:1.45}
${P} .t1s-top:not(:has(s)) .t1s-price{${HEARD_ONLY}}
${P} .t1s-bar{gap:.5rem;padding:.5rem .75rem calc(.5rem + env(safe-area-inset-bottom,0px));background:var(--bk-surface);box-shadow:0 -1px 0 color-mix(in srgb,var(--bk-ink) 16%,transparent)}
}
@media (min-width:640px) and (max-width:1023px){
${WORDS}{margin-inline:max(1rem,calc(50vw - 19rem));padding:2.75rem 2.5rem 2.25rem}
}
`;

const COMPUTER = `
@media (min-width:1024px){
${P} .t1s-photos>dialog{${velvet("d")}}
${P}{--panel:clamp(23rem,33vw,44rem);--rib:clamp(.75rem,1.05vw,1.5rem);--deep:clamp(.5rem,.95vw,1.375rem);--dark:calc(var(--h) + var(--over,0px));${cloth("d", "var(--dark)", UNDER)}}
${P} .t1s-side{position:relative;column-gap:var(--rib);row-gap:var(--rib);padding-bottom:calc(clamp(2.5rem,4vw,5rem) + var(--last,0px) * .6)}
${FIRST}{padding:var(--over,0px) 0 0}
${FIRST}:not([data-bare]) .t1s-poster{display:none}
${FIRST}[data-bare] .t1s-poster{--D:min(66cqh,56cqw)}
${FIRST}[data-cut]>.t1s-photo{margin:0}
${FIRST}[data-cut]>.t1s-photo img{padding:2.5% 4% 4%}
${FIRST}[data-print]>.t1s-photo{align-self:center;flex:none;width:auto;height:calc(100% - 4.5rem);max-width:calc(100% - 4rem);aspect-ratio:1;margin-block:1.5rem auto;border-radius:.625rem;overflow:hidden;box-shadow:0 0 0 .5rem var(--bk-surface-alt),${swept(".25rem", 6, 56)}}
${NEXT}{${WELL}}
${NEXT}::after{${WALL}}
${P} [data-odd] .t1s-cell:last-child:not(:first-child){position:sticky;top:calc(var(--top) + var(--rib));align-self:start}
${NEXT}:nth-child(odd),${WORDS}{margin:0;margin-inline-end:var(--rib)}
.t1l-over{--R:min(17cqh,13cqw);--in:calc(var(--R) * 2.1);--ay:calc(100cqh - var(--R) * 1.9);grid-area:1/1/2/-1}
.t1l-over .t1l-copy::before{inset:0 calc(var(--panel) * -1) 0 0;${cloth("d", "var(--dark)", { flat: UNDER.flat })}}
.t1l-over[data-ltr] .t1l-copy::before{inset:0 0 0 calc(var(--panel) * -1)}
.t1l-over .t1s-track{display:block}
.t1l-over .t1s-cell:first-child{height:100cqh}
.t1l-over .t1s-cell:not(:first-child){display:none}
${P} .t1s-panel-in{justify-content:center}
${P} .t1s-say{flex:0 1 auto;gap:0;padding-block:1rem clamp(1.25rem,3svh,2rem)}
${P} .t1s-name{font-size:1rem;line-height:var(--line);font-weight:900;color:var(--bk-primary-display,var(--bk-primary))}
${P} .t1s-name>span:first-child{${HEARD_ONLY}}
${P} .t1s-sign{--fit-max:min(6.25vw,12svh);line-height:var(--line)}
${P} .t1s-sign>span>span{text-shadow:${sweptWide(0.0425)}}
${P} .t1s-price{margin-top:.25rem;font-size:clamp(1.75rem,2.4vw,3.25rem);line-height:1.4}
${P}[class*="direction:ltr"] .t1s-price{margin-top:.75rem}
${P} .t1s-made{margin-top:.375rem;font-size:clamp(1rem,1.15vw,1.625rem);gap:.375rem 1.25rem}
${P} .t1s-line{margin-top:1rem}
${P} .t1s-asks{margin-top:clamp(.75rem,2svh,1.5rem)}
${P} .t1s-bar{gap:.625rem;padding:0 clamp(1.5rem,2.1vw,2.25rem) clamp(1.25rem,3svh,2.5rem)}
${P} .t1s-bar .t1-go{min-height:clamp(3.5rem,4.2vw,5rem);padding-inline:1.5rem 1.25rem;--say:clamp(1.0625rem,1.3vw,1.625rem)}
${P} .t1s-bar .t1-go{justify-content:center}
${P} .t1s-bar .t1-go>bdi{display:none}
${P} .t1s-bar .t1s-wa{width:clamp(3.5rem,4.2vw,5rem)}
${WORDS}{display:block;align-self:center;padding:clamp(2.5rem,3vw,4rem) clamp(1.5rem,2.2vw,3rem) clamp(2rem,2.6vw,3.25rem)}
${WORDS}>.t1s-lead{font-size:clamp(1.25rem,1.6vw,2.125rem);line-height:1.55}
${WORDS}>:is(.t1s-text,.t1s-facts){font-size:clamp(1rem,1.1vw,1.4375rem)}
${ALONE}:has(>.t1s-facts):has(>:is(.t1s-lead,.t1s-text)){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);grid-template-rows:repeat(12,auto) 1fr;column-gap:clamp(2rem,3.6vw,5rem)}
${ALONE}:has(>.t1s-facts):has(>:is(.t1s-lead,.t1s-text))>*{grid-column:1}
${ALONE}:has(>.t1s-facts):has(>:is(.t1s-lead,.t1s-text))>.t1s-facts{grid-area:1/2/-1/3;margin-top:0}
${ALONE}:has(>.t1s-facts):has(>:is(.t1s-lead,.t1s-text))>section{grid-column:1/-1}
}
`;

export const LAPIS_STAGE = FREE + PIECE + BUYING + PRINTED + GLASS + PHONE + COMPUTER;
