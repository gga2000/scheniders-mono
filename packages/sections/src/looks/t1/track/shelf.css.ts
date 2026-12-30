// =====================================================================
// The shelves: the pitch from above, with the pieces lying on it
// =====================================================================
// The ground is one: the grid paints it under all of its cards, mown in
// stripes as wide as a column and with a chalk line at either end, so a row
// that is not full has no hole in it. A card is a patch of that ground
// (`Patch`) and the words under it.
//
// On the home page's shelf the products over a full row become wide cards:
// the centre circle is painted there, with the piece in it and a player
// wearing it beside. Two photos of a shop's own lie in the circle as two
// boards, a single one with its words in a column beside it.
//
// Pieces land on the pitch as their row comes into view, and a mouse on a
// narrow card brings the photo of the piece in use.
// =====================================================================

import { catalogCss } from "../catalog.css";
import { wideCards } from "../wide-cards";
import { BALL, CUT, FINE, flat, GRAIN, LIES, MOWN, MOWN_IN_THE_DARK, rim, SHADE, shade, SPRINGS, TILE } from "./pitch";
import { CUT_AT_TWO, lead, priceIn, snug } from "../title-face";

const RIM = rim(".42rem");

/** One patch of the pitch with one piece on it (`Patch`). */
export const PATCH = `
.t1k-patch{--turn:5deg;position:relative;isolation:isolate;display:block;aspect-ratio:1/1.2;container-type:size;overflow:clip}
.t1k-patch[data-cut]{aspect-ratio:1/1.12}
.t1k-laid,.t1k-used{position:absolute;display:block}
.t1k-laid{inset:7% 6.5% 4%;${RIM};box-shadow:0 0 0 1px ${shade(12)},${LIES}}
.t1k-laid img{object-fit:cover}
[data-cut]>.t1k-laid{inset:9% 10% 5%;border:0;background:none;box-shadow:none;filter:drop-shadow(${LIES})}
[data-cut]>.t1k-laid img{object-fit:contain;rotate:var(--turn)}
:nth-child(even)>.t1k-patch{--turn:-6deg}
.t1k-patch[data-lying]{--turn:-21deg}
:nth-child(odd)>.t1k-patch[data-lying]{--turn:20deg}
.t1k-used{display:none;inset:0}
.t1k-used img{object-fit:cover;object-position:50% 18%}
`;

const GRID = ".t1k-pitch";
/** The ground under a row of cards: mown in stripes as wide as a column, with a
 *  chalk line at either end. */
export const FIELD = `padding-block:var(--line);background:${TILE} 30% 60%/${GRAIN},${flat("var(--bk-chalk)")} 0 0/100% var(--line) no-repeat,${flat("var(--bk-chalk)")} 0 100%/100% var(--line) no-repeat,repeating-linear-gradient(90deg,var(--stripe) 0 calc(100%/var(--columns)),var(--lane) 0 calc(200%/var(--columns)));background-blend-mode:hard-light,normal,normal,normal`;
const { phone: PHONE_BIG, wide: WIDE_BIG, alone: ALONE } = wideCards(GRID);
/** On wide screens our own piece has its stripe to itself, from line to line. */
const WORN_CUT = `${WIDE_BIG}[data-worn]:has([data-cut])`;

/** The centre circle, in the middle of the stretch between two insets. */
export const CIRCLE = `content:"";position:absolute;z-index:-1;inset:0;margin:auto;height:90cqmin;aspect-ratio:1;border:var(--line) solid var(--bk-chalk);border-radius:50%`;

/** A wide card: the piece in the circle and its photo in use beside it. The
 *  second photo of a shop's own is a second board, thrown on the first. */
const BIG = (card: string) => `
${card} .t1k-patch::before{${CIRCLE}}
${card} .t1k-used{display:block;clip-path:none}
${card} [data-cut]>.t1k-laid{inset-inline:14%}
${card}[data-worn] [data-cut]>.t1k-laid{inset-inline:54% 4%}
${card} [data-cut]>.t1k-used{inset-inline-end:50%}
${card} .t1k-patch:not([data-cut])>.t1k-laid{inset:0;margin:auto;width:auto;height:86%;aspect-ratio:4/5}
${card} .t1k-patch:not([data-cut])>.t1k-used{inset:auto 5% 5% auto;width:auto;height:54%;aspect-ratio:4/5;rotate:4deg;${RIM};box-shadow:0 0 0 1px ${shade(12)},${LIES}}
${card} .t1k-card-name{font-weight:900}
`;

/** The closest pieces to a search that finds nothing lie on the pitch too. */
const NEAR_ROW = ".t1k-field [data-search-wish]>div:not(:last-child) ul";
const NEAR = `${NEAR_ROW}>li`;
const NEAR_PIECES = `
${NEAR_ROW}{border-block:var(--line) solid var(--bk-chalk)}
${NEAR}:nth-child(n){background:${TILE} 30% 60%/${GRAIN},${flat("var(--lane)")};background-blend-mode:hard-light}
${NEAR}:nth-child(even){background:${TILE} 30% 60%/${GRAIN},${flat("var(--stripe)")};background-blend-mode:hard-light}
${NEAR}>a{overflow:visible}
${NEAR}>a>div:first-child{flex:none;width:87%;aspect-ratio:4/5;margin:.75rem auto .5rem;overflow:visible;${RIM}!important;box-shadow:0 0 0 1px ${shade(12)},${LIES}}
${NEAR}>a>div:has(img${CUT}){border:0!important;background:none!important;box-shadow:none;filter:drop-shadow(${LIES})}
${NEAR} img${CUT}{object-fit:contain;rotate:-6deg}
${NEAR}>a>span{padding-block:.5rem .75rem}
${NEAR}>a>span>span:first-child{font-family:var(--bk-font-display);font-size:1rem;font-weight:700;line-height:1.35}
${NEAR}>a>span>span+span{font-weight:900}
@media (min-width:1024px){
${NEAR}>a>div:first-child{margin-block:1.5rem .75rem}
${NEAR}>a>span>span:first-child{font-size:1.375rem}
${NEAR}{--near-price:1.75rem}
}
`;

/** What the shopper writes to the shop when a search finds nothing: boxes
 *  painted on the pitch from edge to edge, as in the order form. */
const WRITE = ".t1k-field [data-search-wish]>div:last-child";
const WRITTEN = `
.t1k-field [data-search-wish]>:is(p:first-child,div:last-child){background:none!important}
${WRITE}{--rule:.3rem}
${WRITE}>form>div{margin:var(--rule) calc(var(--g)*-1) 0;padding-inline:calc(var(--g) - .75rem);background:${TILE} 30% 60%/${FINE} var(--bk-surface-alt);background-blend-mode:hard-light;box-shadow:0 0 0 var(--rule) var(--bk-chalk)}
${WRITE}>form>div:focus-within{outline:none;background:var(--bk-cloth);color:var(--bk-words-on-cloth)}
@media (max-width:1023.98px){${WRITE}>form>button,${WRITE}>a{margin-top:var(--rule)}}
`;

/** On a computer the first row of a catalogue lies whole on the first screen,
 *  its names and prices too: the pitch is as deep as leaves room for them. */
const LIST = ".t1k-field:has([data-catalog-rail])";
const FIRST_ROW = `
${LIST}:not(:has(.t1k-dept)){padding-top:1.75rem}
${LIST} .t1k-head{padding-bottom:.75rem}
${LIST} .t1k-head h2{--fit-max:clamp(4rem,6.4vw,8rem)}
${GRID}:not([data-layer=cards]) .t1k-patch{aspect-ratio:auto;height:clamp(20vw,calc(100svh - 23.25rem - 4vw),28vw)}
`;

/** The departments are boxes in white paint, as the sizes are, and stand on the
 *  pitch's first line; the open one is white cloth. */
const TABS = ".t1k-field [data-catalog-rail]";
const LANES = `
.t1k-field [data-catalog-tools]{margin-bottom:0}
${TABS}{--rule:.3rem;order:1;gap:var(--rule);padding:var(--rule) 0 0}
${TABS} button{flex:1 0 auto;justify-content:center;min-height:3.25rem;background:${TILE} 30% 60%/${FINE} var(--stripe)!important;background-blend-mode:hard-light!important;box-shadow:0 0 0 var(--rule) var(--bk-chalk)}
${TABS} [aria-pressed=true]{background:var(--bk-cloth)!important;color:var(--bk-words-on-cloth)!important}
@media (min-width:1024px){
.t1k-field [data-catalog-tools]{align-items:flex-end;margin-bottom:0}
${TABS}{order:-1;overflow:visible}
${TABS} button{flex:none;min-height:3.75rem}
}
@media (hover:hover){${TABS} button:not([aria-pressed=true]):hover{background:color-mix(in srgb,var(--bk-chalk) 26%,var(--stripe))!important}}
`;

export const SHELVES = `
section:has(>.t1k-field){padding:0}
.t1k-field{${SHADE};${MOWN};--line:.55rem;--t1-tab:color-mix(in srgb,var(--bk-ink) 78%,var(--bk-surface));--t1-more:var(--bk-primary);--t1-on-more:var(--bk-on-primary);position:relative;overflow:clip;padding-block:2.25rem 3.5rem;color:var(--bk-ink);background:${TILE} 0 0/${GRAIN} var(--bk-surface);background-blend-mode:hard-light}
[data-bk-scheme=dark] .t1k-field{${MOWN_IN_THE_DARK}}
.t1k-field [data-catalog-grid]>:not(${GRID}){padding-inline:1rem}
${catalogCss(".t1k-field")}
${LANES}
${NEAR_PIECES}
${WRITTEN}
.t1k-head{padding:0 1rem 1.25rem}
.t1k-head h2{--fit-max:4.5rem;font-weight:900;line-height:${lead(1.05)}}
.t1k-sub{max-width:34rem;margin-top:.5rem;font-size:1.0625rem;font-weight:500;line-height:1.6;text-wrap:balance}
[data-bk-scheme=dark] :is(.t1k-head h2,.t1k-dept h1){color:var(--bk-primary-display)}
.t1k-dept{--ball:4.25rem;display:flex;flex-wrap:wrap;align-items:flex-end;gap:0 1rem;padding:.5rem 1rem 1rem}
.t1k-dept h1{--fit-max:6.5rem;flex:0 1 calc(var(--letters)*var(--fit-max)*.58*var(--bk-display-wide,1));max-width:calc(100% - var(--ball) - 1rem);font-weight:900;line-height:${lead(1.05)}}
.t1k-dept>.t1k-sub{flex:1 0 100%}
.t1k-rolls{position:relative;flex:none;width:var(--ball);height:var(--ball);margin-bottom:.5rem}
.t1k-rolls::before,.t1k-rolls::after{content:"";position:absolute;inset:0;border-radius:50%}
.t1k-rolls::before{translate:16% 20%;background:${shade(38)}}
.t1k-rolls::after{${BALL}}
${GRID}{--columns:2;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));${FIELD}}
.t1k-card{position:relative;display:flex;flex-direction:column;min-width:0}
.t1k-card>.t1k-patch{flex:none}
[data-out] :is(.t1k-laid,.t1k-used){opacity:.45}
.t1k-card-words{flex:1;display:grid;grid-template:auto auto minmax(2.75rem,1fr)/minmax(0,1fr) auto;gap:0 .5rem;padding:.5rem .5rem 1.75rem;padding-inline-start:1rem}
.t1k-card-name{grid-column:1/-1;unicode-bidi:isolate;font-size:1.1875rem;font-weight:750;line-height:1.35}
.t1k-card-name[data-long]{${CUT_AT_TWO}}
.t1k-card-name::after{content:"";position:absolute;inset:0;z-index:1}
.t1k-card-name:focus-visible{outline:none}
.t1k-card:has(.t1k-card-name:focus-visible){outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1k-card-made{grid-area:2/1/auto/-1;display:flex;flex-wrap:wrap;gap:0 .875rem;height:1.625rem;overflow:hidden}
.t1k-card-made:empty{display:none}
.t1k-card-made>span{flex:none;max-width:100%;display:flex;flex-wrap:wrap;align-items:center;gap:0 .6rem;height:1.625rem;overflow:hidden;font-size:1rem;font-weight:600;line-height:1.625rem}
.t1k-card-made .t1k-fig{font-weight:700}
.t1k-card-made s{color:color-mix(in srgb,var(--bk-ink) 70%,var(--bk-surface));text-decoration-thickness:2px}
.t1k-card-made i{width:.875rem;height:.875rem;box-shadow:inset 0 0 0 1px rgb(0 0 0/.22)}
.t1k-card-cost{grid-row:3;align-self:end;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .5rem;min-width:0}
.t1k-card-cost b{color:var(--bk-danger-text);font-size:.9375rem;font-weight:700;line-height:1.5}
.t1k-card .t1k-card-price{${priceIn("var(--room,50vw - 5rem)", "var(--price,1.625rem)", 0.44, 1.15)};font-weight:900;line-height:1.7}
.t1k-card .t1k-card-price small{margin:0;font:700 .55em/1 var(--bk-font-body),sans-serif}
.t1k-card-plus{position:relative;grid-row:3;align-self:end;width:2.75rem;height:2.75rem}
.t1k-field>div:has(>.t1k-more){margin-top:2.5rem}
.t1k-more{display:flex;align-items:center;justify-content:center;gap:.625rem;width:calc(100% - 2rem);min-height:4.25rem!important;background:var(--bk-primary);color:var(--bk-on-primary);font-size:${snug("1.5rem", "1.125rem")};font-weight:900;transition:background-color .15s}
.t1k-more:hover{background:color-mix(in srgb,var(--bk-primary) 88%,var(--bk-on-primary))}
.t1k-more .material-symbols-outlined{font-size:1.75rem}
.t1k-more:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
@media (max-width:767px){
${BIG(PHONE_BIG)}
${PHONE_BIG}{--price:2rem;--room:(100vw - 5.75rem);grid-column:1/-1}
${PHONE_BIG} .t1k-patch{aspect-ratio:1}
${PHONE_BIG} .t1k-card-words{padding-top:.875rem;background:${TILE} 30% 60%/${FINE},${flat("var(--stripe)")};background-blend-mode:hard-light}
${PHONE_BIG}[data-worn] .t1k-patch:not([data-cut])>.t1k-laid{inset:6% auto auto 0;margin:0;inset-inline:5% auto;rotate:-2.5deg}
${PHONE_BIG} .t1k-card-name{font-size:1.9375rem;line-height:1.3}
${PHONE_BIG} .t1k-card-name[data-long]{font-size:1.4375rem}
${PHONE_BIG} .t1k-card-made,${PHONE_BIG} .t1k-card-made>span{height:2rem;font-size:1.25rem;line-height:2rem}
}
@media (min-width:768px){
.t1k-field{--line:.8rem;padding-block:4rem 6rem}
.t1k-field [data-catalog-grid]>:not(${GRID}){padding-inline:2rem}
.t1k-head{padding:0 2rem 2rem}
.t1k-head h2{--fit-max:clamp(4.5rem,9vw,11rem)}
.t1k-dept{--ball:clamp(6rem,9vw,11rem);gap:0 2rem;padding:0 2rem 1.5rem}
.t1k-dept h1{--fit-max:clamp(7rem,12vw,15rem);max-width:calc(100% - var(--ball) - 2rem)}
.t1k-rolls{margin-bottom:1rem}
${GRID}{--columns:4;grid-template-columns:repeat(4,minmax(0,1fr))}
.t1k-card{--price:clamp(1.5rem,2.1vw,2.75rem);--room:(21vw - 3.15rem)}
.t1k-card-words{padding:.75rem clamp(.5rem,1.1vw,1.25rem) clamp(2rem,3vw,3.5rem);padding-inline-start:clamp(1rem,2vw,2.25rem)}
.t1k-card-name{font-size:clamp(1.1875rem,1.7vw,2.25rem)}
.t1k-card-made,.t1k-card-made>span{height:2.125rem;font-size:clamp(1rem,1.25vw,1.625rem);line-height:2.125rem}
.t1k-card-plus{width:clamp(2.75rem,3.2vw,4rem);height:clamp(2.75rem,3.2vw,4rem)}
${BIG(WIDE_BIG)}
${WIDE_BIG}{--price:clamp(1.75rem,2.7vw,3.5rem);--room:(36vw - 1.75rem);grid-column:span 2}
${WIDE_BIG} .t1k-card-name{font-size:clamp(1.5rem,2.5vw,3.25rem);line-height:${lead(1.25)}}
${WIDE_BIG}[data-worn] .t1k-card-words{grid-template-columns:auto auto minmax(0,1fr);column-gap:clamp(1rem,1.6vw,2rem)}
${WIDE_BIG} .t1k-patch{aspect-ratio:2/1.2}
${WIDE_BIG} .t1k-patch[data-cut]{aspect-ratio:2/1.12}
${WORN_CUT}{--room:(20vw - 3rem);display:grid;grid-template:auto minmax(0,1fr)/repeat(2,minmax(0,1fr))}
${WORN_CUT}::before{content:"";grid-area:1/1/2/3;aspect-ratio:2/1.12}
${WORN_CUT} .t1k-patch{grid-area:1/1/3/3;aspect-ratio:auto}
${WORN_CUT} .t1k-patch::before{inset-inline:46.3% auto;width:50.4%;height:auto}
${WORN_CUT} .t1k-patch>.t1k-laid{inset-block:8% 9%}
${WORN_CUT} .t1k-patch>.t1k-used{inset:0 auto auto;inset-inline:0 auto;width:50%;aspect-ratio:1/1.12}
${WORN_CUT} .t1k-card-words{grid-area:2/1/3/2}
${WIDE_BIG}[data-worn] .t1k-patch:not([data-cut])>.t1k-laid{inset:6% auto auto 0;margin:0;inset-inline:9% auto;rotate:-2.5deg}
${WIDE_BIG}[data-worn] .t1k-patch:not([data-cut])>.t1k-used{inset:auto 10% 7% auto;inset-inline:auto 10%;height:66%}
${WIDE_BIG}:not([data-worn]){--room:(20vw - 2.5rem);display:grid;grid-template:auto minmax(0,1fr)/44% minmax(0,1fr)}
${WIDE_BIG}:not([data-worn])::before{content:"";grid-area:1/1/2/3;aspect-ratio:2/1.2}
${WIDE_BIG}:not([data-worn]) .t1k-patch{grid-area:1/1/3/3;aspect-ratio:auto}
${WIDE_BIG}:not([data-worn]) .t1k-patch::before{inset-inline:44% 1%;width:auto;height:auto}
${WIDE_BIG}:not([data-worn]) .t1k-patch>.t1k-laid{inset-inline:44% 1%;height:min(80%,55cqw)}
${WIDE_BIG}:not([data-worn]) .t1k-card-words{grid-area:1/1/3/2;display:grid;grid-template:none/minmax(0,1fr);align-content:end;align-self:end;z-index:1}
${WIDE_BIG}:not([data-worn]) .t1k-card-name{font-size:clamp(1.75rem,3.4vw,4.5rem);line-height:${lead(1.2)}}
${WIDE_BIG}:not([data-worn]) .t1k-card-name[data-long]{-webkit-line-clamp:6;font-size:clamp(1.25rem,1.9vw,2.5rem);line-height:1.45}
${WIDE_BIG}:not([data-worn]) .t1k-card-plus{grid-row:4;margin-top:.5rem}
${ALONE}{grid-column:2/span 2}
.t1k-more{width:auto;min-width:22rem;min-height:4.75rem!important;font-size:${snug("1.875rem", "1.25rem")}}
}
@media (min-width:1024px){${FIRST_ROW}}
@media (min-width:1024px) and (hover:hover){
.t1k-used{display:block;clip-path:inset(100% 0 0)}
.t1k-card:hover .t1k-used{clip-path:inset(0)}
.t1k-patch:not([data-cut])>.t1k-used{inset:7% 6.5% 4%;${RIM}}
.t1k-card:hover [data-cut]>.t1k-laid img{rotate:calc(var(--turn)*-.35);scale:1.05}
.t1k-card .t1-swift{position:relative;inset:auto;grid-area:2/1/auto/-1;display:flex;flex-wrap:wrap;height:2.5rem;margin-inline-start:-.5rem;overflow:hidden;background:none;opacity:1;translate:none}
.t1k-card .t1-swift button{flex:none;min-width:2.25rem;height:2.5rem;padding-inline:.5rem;font:700 clamp(1rem,1.25vw,1.625rem)/1 var(--bk-font-figures),var(--bk-font-body),sans-serif}
.t1k-card .t1-swift .material-symbols-outlined{font-size:1.25rem}
.t1k-card:has(.t1-swift) .t1k-card-made{display:none}
}
@media (min-width:1024px) and (hover:hover) and (prefers-reduced-motion:no-preference){
.t1k-used{transition:clip-path .36s cubic-bezier(.65,0,.15,1)}
.t1k-laid img{transition:rotate .5s ${SPRINGS},scale .5s ${SPRINGS}}
}
@media (prefers-reduced-motion:no-preference){
.t1k-rolls::before{animation:t1k-shade-lands .8s both}
.t1k-rolls::after{animation:t1k-ball-lands .8s both,t1k-ball-turns .8s steps(11) both}
}
@keyframes t1k-ball-lands{0%{scale:2.1;translate:-45% -60%;animation-timing-function:cubic-bezier(.5,0,1,.7)}46%{scale:1;translate:0 0;animation-timing-function:cubic-bezier(0,.6,.5,1)}66%{scale:1.16;translate:-7% -9%;animation-timing-function:cubic-bezier(.5,0,1,.6)}84%{scale:1;translate:0 0;animation-timing-function:cubic-bezier(0,.6,.5,1)}92%{scale:1.03;translate:-1.5% -2%}100%{scale:1;translate:0 0}}
@keyframes t1k-shade-lands{0%{opacity:0;translate:120% 150%}46%{opacity:1;translate:16% 20%}66%{translate:26% 33%}84%{translate:16% 20%}92%{translate:18% 22.5%}100%{translate:16% 20%}}
@keyframes t1k-ball-turns{from{background-position:0 0}to{background-position:100% 0}}
@supports (animation-timeline:view()){
@media (prefers-reduced-motion:no-preference){
[data-store-root]:not([data-bk-motion=reduce]) ${GRID} .t1k-laid{animation:t1k-lands linear both;animation-timeline:view();animation-range:entry 5% cover 34%}
}
}
@keyframes t1k-lands{0%{scale:1.16;translate:-.5rem -.65rem}62%{scale:.985;translate:0 0}82%{scale:1.012}100%{scale:1;translate:0 0}}
`;
