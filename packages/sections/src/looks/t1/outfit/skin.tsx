// =====================================================================
// The outfit look's stylesheets
// =====================================================================
// Flat colour that touches flat colour: two pinks, burgundy, and tomato
// red for the large words and for the one thing to press. Heavy type as
// wide as the box it stands in. The brand kit carries the colours, so a
// merchant's own palette repaints all of it.
//
// `OutfitStyle` dresses the look's own pieces and nothing else, because any
// store can place them; each piece prints it, and React keeps one copy a
// page. `OutfitShopStyle` dresses the shop around them (header, menu,
// footer, cart, order form) and is printed only by the look's own header
// and footer.
// =====================================================================

import { catalogCss } from "../catalog.css";
import { FIT_CSS } from "../../../helpers/fit";
import { PROMO_CSS } from "../page-parts";
import { pagesOpeningWith, shopCss } from "../shop.css";
import { CLOTH, DARK_PATCHES, HEM, LABEL, PATCHES } from "./cloth";
import { ON_TOMATO, TOMATO, TOMATO_WORDS } from "./colours";
import { OUTFIT_PAGES } from "./pages.css";
import { digit, DOTS, lead, titleFace } from "../title-face";

/** Small words in tomato: darker, so they read on the pinks. */
const TOMATO_INK = `color-mix(in srgb,${TOMATO_WORDS} 78%,var(--bk-ink))`;
const ROOT = "[data-store-root]";

/** The room the look stands in. The files are maps of light, not colour
 *  (hard-light over the shop's own surface), so a merchant's palette paints
 *  the room too. A white shop's wall is a shade under white, or no sun would
 *  show on it and a white shirt would melt into it (`--t1o-wall`). A dark shop
 *  gets the same window at dusk (`--t1o-dusk`), so its pale words keep their
 *  ground, and dark tiles (`--t1o-white`). */
export const room = (file: "m" | "d", at: string) =>
  `background:linear-gradient(var(--t1o-dusk,transparent) 0 0),url(/looks/t1/outfit-room-${file}.webp) ${at}/cover var(--t1o-wall,var(--bk-surface));background-blend-mode:normal,hard-light`;
/** What a dark shop lays over the closing photo: its own ground, behind the
 *  title. The words are pale there, and so are most photos. */
const night = (side = "") => `:where([data-bk-scheme=dark]) ${side}.t1o-scene-photo::after`;
/** The grounds a shop's colours give: its wall, and what is sewn on its cloth. */
export const GROUNDS = `${ROOT}{${PATCHES}}@supports (color:oklch(from red l c h)){${ROOT}{--t1o-wall:oklch(from var(--bk-surface) min(l,.9) c h)}}${ROOT}[data-bk-scheme=dark]{${DARK_PATCHES};--t1o-dusk:color-mix(in srgb,var(--bk-surface) 68%,transparent);--t1o-white:var(--bk-surface)}`;

/** The home page's grid has no last row with a hole in it: the one, two or
 *  three products over a full row become big photos (the first, the eighth,
 *  the last two). A shelf of up to four, or of six, takes the columns that
 *  fit it. The catalogue keeps one size, since its count follows the
 *  shopper's filters. */
const SHELF = "[data-layer=cards].t1o-grid";
const holding = (count: string) => `${SHELF}:has(>:last-child${count})`;
const ODD = holding(":nth-child(2n+1)");
const TWO_OVER = holding(":nth-child(4n+2):nth-child(n+10)");
const ONE_OVER = holding(":nth-child(4n+1):nth-child(n+5)");
const THREE_OVER = holding(":nth-child(4n+3):nth-child(n+7)");
const PAIR = ":is(:first-child,:nth-child(8))";
const PHONE_BIG = `:is(${ODD}>:first-child,${TWO_OVER}>${PAIR})`;
const WIDE_BIG = `:is(${ONE_OVER}>:first-child,${TWO_OVER}>${PAIR},${THREE_OVER}>:is(:first-child,:nth-last-child(-n+2)))`;

/** Two pinks by turns, so no two tiles that touch share one: which places
 *  take the deeper pink. A big tile shifts the turns after it. */
const chequer = (grid: string, deep: string) =>
  `${grid}>*{--tile:var(--t1o-pale)}${grid}>:is(${deep
    .split(" ")
    .map((n) => `:nth-child(${n})`)
    .join()}){--tile:var(--t1o-deep)}`;

const SHELF_RULES = `
@media (max-width:767px){
${chequer(".t1o-grid", "4n+1 4n+4")}
${chequer(ODD, "4n+3 4n+4")}
${chequer(TWO_OVER, "3 7 4n+4 4n+9")}
${PHONE_BIG}{grid-column:1/-1}
${PHONE_BIG} .t1o-card-photo{aspect-ratio:4/5}
${PHONE_BIG} [data-cut] .t1o-card-worn{display:block}
}
@media (min-width:768px){
${chequer(".t1o-grid", "8n+1 8n+3 8n+6 8n+8")}
${chequer(`:is(${ONE_OVER},${THREE_OVER})`, "3 8n+4 8n+7 8n+9 8n+10")}
${chequer(TWO_OVER, "3 8n+4 8n+7 8n+9 8n+14")}
${chequer(holding(":is(:nth-child(3),:nth-child(6))"), "2n+1")}
${holding(":first-child")}{grid-template-columns:minmax(0,44rem);justify-content:center}
${holding(":nth-child(2)")}{grid-template-columns:repeat(2,minmax(0,1fr))}
${holding(":is(:nth-child(3),:nth-child(6))")}{grid-template-columns:repeat(3,minmax(0,1fr))}
${WIDE_BIG}{grid-column:span 2;grid-row:span 2}
${WIDE_BIG} .t1o-card-photo{aspect-ratio:auto}
${THREE_OVER}>:nth-last-child(-n+2) .t1o-card-photo{aspect-ratio:1}
${WIDE_BIG} [data-cut] .t1o-card-worn{display:block;opacity:1!important}
}
`;

/** What the pieces are painted with, wherever they stand. The deeper pink has
 *  a little ink in it, or a white shop would have one white for both. */
const PIECES = `${GROUNDS}
:is(.t1o-builder,.t1o-box,.t1o-rooms,.t1o-scene,[data-piece-stage=outfit]){--digit:${digit(0.57)};--t1o-pale:color-mix(in srgb,var(--bk-surface-alt) 48%,var(--t1o-white,#fff));--t1o-deep:color-mix(in srgb,var(--bk-ink) 5%,var(--bk-surface-alt));--t1-go:${TOMATO};--t1-on-go:${ON_TOMATO};--t1-sheet:var(--t1o-pale);--t1-opt:var(--bk-surface-alt);--t1-title-weight:900}
`;

/** A page that opens in the pink room: the header lies over it. */
const OPEN = pagesOpeningWith("[data-outfit-builder][data-lead]", "outfit");

const BUILDER = `
.t1o-builder{--top:3.5rem;--bar:4.5rem;--line:${lead(0.86)};position:relative;isolation:isolate;display:flex;flex-direction:column;height:calc(100svh - var(--t1-promo,0px) - var(--top));min-height:30rem;overflow:clip;color:var(--bk-ink);${room("m", "50% 100%")}}
.t1o-stage{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.t1o-poster{flex:none;font-weight:900;color:${TOMATO_WORDS};text-align:center;padding-top:.25rem}
.t1o-poster .fit{line-height:var(--line)}
.t1o-poster-lines{display:block;padding-inline:.5rem}
.t1o-poster-stack{display:none}
.t1o-figure{position:relative;flex:1;min-height:0;container-type:size;margin-top:-1.5vw}
[data-lead] .t1o-figure{margin-top:-5.5vw}
.t1o-builder:not([data-lead]) .t1o-poster{padding-top:1.25rem}
.t1o-strips{--W:min(calc(100cqh / 1.73),92cqw);position:absolute;inset:auto 0 0}
.t1o-floor{position:absolute;inset:auto 0 -1.5%;margin-inline:auto;width:calc(var(--W) * .9);height:9%;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--bk-ink) 46%,transparent),transparent)}
.t1o-strip{--half:.3;--P:calc(50cqw + var(--W) * var(--half) - 2.5rem);position:relative;z-index:calc(4 - var(--row));display:flex;min-width:0;height:calc(var(--W) * var(--r));overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;user-select:none;-webkit-user-select:none}
.t1o-strip::-webkit-scrollbar,.t1o-thumbs::-webkit-scrollbar{display:none}
.t1o-strip[data-strip="1"]{--half:.215;margin-top:calc(var(--W) * -.285)}
.t1o-strip[data-strip="2"]{--half:.215;margin-block:calc(var(--W) * -.285) calc(var(--W) * -.03)}
.t1o-ghosts{flex:none;width:calc((100% - var(--P)) / 2);display:flex;overflow:hidden;cursor:pointer}
.t1o-ghosts[data-side=before]{justify-content:flex-end}
[data-ring]>.t1o-ghosts{width:calc((100% + var(--P)) / 2);overflow:clip}
[data-ring] [data-twin]{scroll-snap-align:center}
.t1o-plate{--k:.8;position:relative;display:block;flex:none;width:var(--P);height:100%}
.t1o-live{scroll-snap-align:center}
.t1o-live:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-6px}
[data-strip="1"] .t1o-plate{--k:1}
[data-strip="2"] .t1o-plate{--k:.6}
[data-shape=figure] .t1o-plate img{inset:0 auto auto 50%!important;width:calc(var(--W) * var(--k))!important;max-width:none;height:calc(var(--W) * var(--k))!important;translate:-50% 0}
.t1o-panel{position:relative;flex:none}
.t1o-rows{display:grid;grid-template-columns:repeat(var(--rows),minmax(0,1fr));height:5.25rem;padding-inline:.375rem}
.t1o-row{position:relative;min-width:0;padding:.375rem .5rem 0}
.t1o-who{display:flex;flex-direction:column}
.t1o-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;min-height:3em;font-size:.8125rem;font-weight:500;line-height:1.4;${DOTS}}
.t1o-price{font-size:min(1.125rem,((100vw - .75rem)/var(--rows) - 2.625rem)/(var(--chars)*.6));font-weight:800;line-height:1.5}
.t1o-price small{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1o-cost{display:flex;align-items:center;justify-content:space-between;gap:.125rem;height:1.6875rem}
.t1o-next{display:flex}
.t1o-next::after{content:"";position:absolute;inset:0}
.t1o-sizes{display:none}
.t1o-next:focus-visible::after,.t1o-name:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1o-thumbs{display:none}
.t1o-bar{display:flex;height:var(--bar)}
.t1o-shuffle{flex:none;display:grid;place-items:center;width:4.25rem;background:var(--bk-ink);color:var(--bk-surface)}
.t1o-shuffle span{display:block;transition:transform .7s cubic-bezier(.3,1.4,.5,1)}
.t1o-add{flex:1;min-width:0;min-height:4.5rem;width:100%;display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding-inline:1.25rem 1rem;background:${TOMATO};color:${ON_TOMATO};--say:clamp(.9375rem,4.2vw,1.1875rem);--sum:clamp(1.5rem,6.6vw,2rem);container-type:inline-size;font-size:var(--say);font-weight:800;line-height:1.3;text-align:start;text-wrap:balance;transition:background-color .15s}
.t1o-add:hover{background:color-mix(in srgb,${TOMATO} 88%,black)}
.t1o-add:focus-visible,.t1o-shuffle:focus-visible{outline:3px solid var(--bk-surface);outline-offset:-7px}
[data-outfit-added]+.t1o-add{display:none}
.t1o-face{display:contents}
.t1o-total{flex:none;font-size:clamp(1rem,calc((100cqi - .75rem - min(var(--words,9),18)*.62*var(--say))/(var(--chars,6)*.63 + 1)),var(--sum));line-height:1;font-weight:900}
.t1o-total small{font-size:.5em}
[data-shape=board]{--line:${lead(1.26)};height:auto;min-height:0}
[data-shape=board] .t1o-figure{flex:none;container-type:normal;margin-top:0}
[data-shape=board] .t1o-strips{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));height:min(100vw,calc(100svh - 21rem));min-height:20rem}
[data-outfit-builder="1"] .t1o-strips{grid-template-columns:minmax(0,1fr);height:min(112vw,calc(100svh - 21rem))}
[data-outfit-builder="3"][data-shape=board] .t1o-strips{grid-template:repeat(2,minmax(0,1fr))/minmax(0,3fr) minmax(0,2fr);height:min(112vw,calc(100svh - 21rem))}
[data-outfit-builder="3"][data-shape=board] [data-strip="0"]{grid-row:1/-1}
[data-shape=board] .t1o-strip{height:auto;margin:0}
[data-shape=board] .t1o-plate{width:100%;overflow:clip}
[data-shape=board] [data-many] .t1o-plate{width:calc(100% - 1rem)}
[data-shape=board] .t1o-ghosts{width:0}
[data-shape=board] [data-side=after]{width:1rem}
[data-shape=board] .t1o-live{scroll-snap-align:start}
@media (prefers-reduced-motion:no-preference){
.t1o-strip{animation:t1o-in 1s linear(0,.32 9%,.78 20%,1.03 31%,1.06 38%,1.02 52%,.995 66%,1) backwards;animation-delay:calc(var(--row) * 90ms)}
[data-strip="0"]{--from:0,-14%}
[data-strip="1"]{--from:20%,0}
[data-strip="2"]{--from:-20%,0}
[data-shape=board] .t1o-strip{--from:0,8%}
.t1o-name{animation:t1o-name .35s cubic-bezier(.2,.7,.2,1)}
}
@media (prefers-reduced-motion:reduce){.t1o-shuffle span{transition:none}}
@keyframes t1o-in{from{transform:translate(var(--from,20%,0))}}
@keyframes t1o-name{from{transform:translateY(40%);opacity:0}}
@media (min-width:1024px){
.t1o-builder,[data-shape=board]{--top:4.5rem;--bar:5.25rem;--panel:clamp(21.25rem,29vw,32.5rem);--h:clamp(30rem,calc(100svh - var(--t1-promo,0px) - var(--top)),80rem);display:grid;grid-template:minmax(0,1fr)/var(--panel) minmax(0,1fr);height:var(--h);background:none}
.t1o-stage{grid-area:1/2;overflow:clip;${room("d", "50% 60%")}}
.t1o-poster{padding-top:var(--lay,.75rem)}
.t1o-figure{margin-top:-1vw}
.t1o-panel{--row-h:calc((var(--h) - var(--bar) - var(--lay,0px)) / var(--rows));--t:min(calc((var(--panel) - 5.5rem) / 4),calc(var(--row-h) - 4.25rem));grid-area:1/1;display:flex;flex-direction:column;padding-top:var(--lay,0px);background:var(--bk-surface-alt)}
.t1o-rows{flex:1;min-height:0;height:auto;padding:0;grid-template:repeat(var(--rows),minmax(0,1fr))/minmax(0,1fr)}
.t1o-row{display:flex;flex-direction:column;justify-content:center;gap:.625rem;padding:0 2rem}
.t1o-row+.t1o-row{border-top:1px solid var(--bk-divider)}
.t1o-who{flex-direction:row;align-items:baseline;justify-content:space-between;gap:1rem}
.t1o-name{display:block;min-height:0;white-space:nowrap;text-overflow:ellipsis;font-size:clamp(1.0625rem,1.35vw,1.375rem);font-weight:700}
.t1o-name:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.3em}
.t1o-price{font-size:clamp(1rem,1.2vw,1.1875rem);font-weight:500}
.t1o-price small{position:static;width:auto;height:auto;clip-path:none}
.t1o-cost{display:contents}
.t1o-next{display:none}
.t1o-sizes{display:flex;flex-wrap:wrap;gap:0 .75rem;height:1.5em;overflow:hidden;font-size:1rem}
.t1o-row:has(.t1o-sizes) .t1o-name{font-size:clamp(1.25rem,1.9vw,2rem)}
.t1o-thumbs{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:var(--t);justify-content:start;gap:.5rem;overflow-x:auto;scrollbar-width:none}
.t1o-thumbs button{position:relative;aspect-ratio:1;overflow:hidden;background:var(--bk-surface);transition:background-color .2s}
.t1o-thumbs button::after{content:"";position:absolute;inset:auto 0 0;height:4px;background:${TOMATO_WORDS};transform:scaleX(0);transition:transform .35s cubic-bezier(.2,.7,.2,1)}
.t1o-thumbs button:hover,.t1o-thumbs [aria-pressed=true]{background:color-mix(in srgb,var(--bk-surface-alt) 25%,var(--t1o-white,#fff))}
.t1o-thumbs [aria-pressed=true]::after{transform:none}
.t1o-thumbs button:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1o-add{min-height:5.25rem;padding-inline:clamp(1.25rem,1.7vw,2rem) clamp(.875rem,1.2vw,1.25rem);--say:clamp(1rem,1.25vw,1.375rem);--sum:clamp(1.5rem,2vw,2.375rem)}
.t1o-shuffle{width:clamp(4.25rem,5.6vw,6rem)}
[data-shape=board] .t1o-poster{--fit-max:calc(var(--h) * .26)}
[data-shape=board] .t1o-poster-lines{padding-inline:1.5rem}
[data-shape=board] .t1o-figure{flex:1;margin-top:0}
[data-shape=board] [data-many] .t1o-plate{width:100%}
[data-shape=board] [data-side=after]{width:0}
[data-shape=board] .t1o-strips{position:absolute;inset:0;height:auto!important;min-height:0;grid-template:minmax(0,1fr)/repeat(var(--rows),minmax(0,1fr))!important}
[data-shape=board] [data-strip="0"]{grid-row:auto!important}
[data-outfit-builder="1"] .t1o-stage{flex-direction:row}
[data-outfit-builder="1"] .t1o-poster{--line:${lead(1)};--fit-max:calc((var(--h) - var(--lay,0px)) / var(--stack) / var(--line));flex:1;min-width:0;display:grid;align-content:center;padding:0 1rem}
[data-outfit-builder="1"] .t1o-poster-lines{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
[data-outfit-builder="1"] .t1o-poster-stack{display:grid}
[data-outfit-builder="1"] .t1o-figure{flex:none;width:min(52%,calc(var(--h) * .8));margin:0}
[data-outfit-builder="1"] .t1o-row{justify-content:flex-end;padding-bottom:2rem}
[data-outfit-builder="1"] .t1o-who{flex-direction:column;gap:.25rem}
[data-outfit-builder="1"] .t1o-name{font-size:clamp(1.5rem,2.4vw,2.5rem);white-space:normal;line-height:1.35}
}
@media (min-width:1024px) and (min-aspect-ratio:1/1){
[data-shape=figure] .t1o-stage{--over:var(--lay,1.75rem);--col:min(calc((var(--h) - var(--over) - 1rem) * .61),calc((100vw - var(--panel)) * .54));display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr) var(--col);padding:var(--over) 0 1rem}
[data-shape=figure] .t1o-stage:not(:has(>.t1o-poster)){grid-template-columns:minmax(0,1fr)}
[data-shape=figure] .t1o-poster{--line:${lead(1.2)};align-self:center;margin-inline:clamp(1.25rem,2vw,2.75rem) calc(var(--col) * -.14);padding:0}
[data-shape=figure] .t1o-poster-lines{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
[data-shape=figure] .t1o-poster-stack{display:grid;--fit-max:calc((var(--h) - var(--over) - 3rem) / var(--stack) / var(--line))}
[data-shape=figure] .t1o-figure{grid-column:-2;margin:0}
[data-shape=figure] .t1o-strip{--P:100cqw}
[data-shape=figure] .t1o-strip{-webkit-mask:linear-gradient(90deg,transparent,#000 9%,#000 91%,transparent);mask:linear-gradient(90deg,transparent,#000 9%,#000 91%,transparent)}
}
`;

/** The catalogue's last row, when it is short: the footer's cloth steps up
 *  into the places left over, two to a row on a phone and four on a computer. */
const SHORT_ROW = `
@media (max-width:767px){
.t1o-grid:not([data-layer=cards]):has(>.t1o-card:last-child:nth-child(odd))::after{content:"";${CLOTH}}
}
@media (min-width:768px){
.t1o-grid:not([data-layer=cards]):has(>.t1o-card:last-child:not(:nth-child(4n)))::after{content:"";${CLOTH};grid-column:4/-1}
.t1o-grid:not([data-layer=cards]):has(>.t1o-card:last-child:nth-child(4n+2))::after{grid-column:3/-1}
.t1o-grid:not([data-layer=cards]):has(>.t1o-card:last-child:nth-child(4n+1))::after{grid-column:2/-1}
}
`;

/** The departments are blocks of the same two pinks, side by side from the
 *  screen's edge, and stand right on the pieces; the open one is burgundy, as a
 *  chosen size is. */
const TABS = ".t1o-box [data-catalog-rail]";
const CLOTHS = `
.t1o-box [data-catalog-tools]{margin-bottom:0}
${TABS}{order:1;gap:0;padding-inline:0}
${TABS} button{flex:1 0 auto;justify-content:center;min-height:3.5rem;background:var(--t1o-pale)!important}
${TABS} button:nth-child(even){background:var(--t1o-deep)!important}
${TABS} [aria-pressed=true]:nth-child(n){background:var(--bk-ink)!important;color:var(--bk-surface)!important}
@media (min-width:768px) and (max-width:1023px){
${TABS}{margin-inline:-2rem}
${TABS} button:first-child{padding-inline-start:2rem!important}
}
@media (min-width:1024px){
.t1o-box [data-catalog-tools]{align-items:stretch;margin-bottom:0}
${TABS}{order:-1;margin-inline-start:-2rem}
${TABS} button{flex:none;min-height:4.25rem;padding-inline:1.75rem!important}
${TABS} button:first-child{padding-inline-start:2rem!important}
}
@media (hover:hover){${TABS} button:not([aria-pressed=true]):hover{background:color-mix(in srgb,var(--bk-ink) 14%,var(--bk-surface-alt))!important}}
`;

/** On a computer the first row of a catalogue stands whole on the first screen,
 *  its names and prices too: the photos are as tall as leaves room for them. */
const LIST = ".t1o-box:has([data-catalog-rail])";
const FIRST_ROW = `
@media (min-width:1024px){
section:has(>.t1o-box [data-catalog-rail]){padding-top:1.75rem}
${LIST} .t1o-head{padding-bottom:1.25rem}
${LIST} .t1o-big{font-size:clamp(3.5rem,6.2vw,8rem)}
.t1o-grid:not([data-layer=cards]) .t1o-card-photo{flex:1 0 auto;aspect-ratio:auto;height:clamp(20vw,calc(100svh - 20.5rem - 6.6vw),30vw)}
}
`;

const GRID = `
section:has(>.t1o-box){padding-inline:0;padding-bottom:0}
.t1o-box{--t1-tab:color-mix(in srgb,var(--bk-ink) 74%,var(--bk-surface))}
.t1o-card-plus{--t1-plus:${TOMATO};--t1-on-plus:${ON_TOMATO}}
.t1o-card-plus[data-done]{--t1-go:var(--bk-ink);--t1-on-go:var(--bk-surface)}
.t1o-box [data-catalog-grid]>:not(.t1o-grid){padding-inline:1rem}
${catalogCss(".t1o-box")}
${CLOTHS}
.t1o-head{padding:0 1rem 1.25rem}
.t1o-big{font-size:clamp(2.75rem,14vw,4.25rem);font-weight:900;line-height:${lead(1.2)};text-wrap:balance}
.t1o-sub{max-width:34rem;margin-top:.25rem;font-size:1rem;font-weight:500;line-height:1.6}
.t1o-title{padding:.25rem .75rem 1.25rem;color:${TOMATO_WORDS}}
.t1o-title h1{--fit-max:6.5rem;font-weight:900;line-height:${lead(1.2)}}
.t1o-title .t1o-sub{padding-inline:.25rem;color:var(--bk-ink)}
.t1o-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:dense}
.t1o-card{--text:6.25rem;--t1-swift-at:var(--text);position:relative;display:flex;flex-direction:column;min-width:0;background:var(--tile);color:var(--bk-ink)}
.t1o-card-photo{position:relative;flex:1;min-height:0;aspect-ratio:5/6;overflow:hidden}
.t1o-card-photo img{transition:scale .7s cubic-bezier(.2,.7,.2,1),opacity .3s}
.t1o-card-photo[data-cut]>img:first-child{object-fit:contain;padding:5% 0 0;transform:scale(1.04)}
.t1o-card-photo[data-wide]>img:first-child{padding:0;transform:scale(1.12)}
.t1o-card-worn{display:none}
.t1o-card-blank{position:absolute;inset:0;display:grid;align-content:center;padding:1rem .75rem 0;color:${TOMATO_WORDS};font-weight:900;line-height:${lead(1.15)}}
.t1o-card-text{flex:none;display:flex;flex-direction:column;justify-content:flex-end;min-height:var(--text);padding:.5rem .875rem .625rem}
.t1o-card-sizes{display:flex;flex-wrap:wrap;gap:0 .5rem;font-size:.8125rem;font-weight:600;line-height:1.25rem}
.t1o-card-sizes s{color:color-mix(in srgb,currentColor 55%,var(--tile));text-decoration-thickness:1.5px}
.t1o-card-line{padding-inline-end:2rem}
.t1o-card:not(:has(>.t1o-card-plus)) .t1o-card-line{padding-inline-end:0}
.t1o-card-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:.875rem;font-weight:500;line-height:1.45;${DOTS}}
.t1o-card-name::after{content:"";position:absolute;inset:0;z-index:1}
.t1o-card-name:focus-visible{outline:none}
.t1o-card-name:focus-visible::after{outline:3px solid var(--bk-ink);outline-offset:-4px}
.t1o-card-line{display:flex;flex-wrap:wrap-reverse;align-items:center;gap:0 .625rem;height:1.75rem;overflow:hidden;font-size:.8125rem}
.t1o-card-line b{font-weight:700;line-height:1.4;color:${TOMATO_INK}}
.t1o-card-line:has(b){height:auto}
.t1o-card-line i{width:.875rem;height:.875rem;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--bk-ink) 18%,transparent)}
.t1o-card:has(.t1o-card-line b) .t1o-card-name{-webkit-line-clamp:1}
.t1o-card-price{font-size:min(1.1875rem,(50vw - 6rem)/(var(--chars)*.6));font-weight:800;line-height:1.75rem}
.t1o-card-price small{margin-inline-start:.25rem;font-size:.6875rem;font-weight:500}
.t1o-card-plus{position:absolute;inset-inline-end:0;bottom:0}
.t1o-more{width:100%;min-height:4.75rem!important;justify-content:space-between;padding-inline:1rem;background:var(--bk-ink);color:var(--bk-surface);font-size:1.375rem;font-weight:800}
.t1o-more .material-symbols-outlined{font-size:1.875rem}
.t1o-more:focus-visible{outline:3px solid currentColor;outline-offset:-6px}
.t1o-box>div:has(>.t1o-more){margin-top:0}
@media (min-width:768px){
.t1o-box [data-catalog-grid]>:not(.t1o-grid){padding-inline:2rem}
.t1o-head{padding:0 2rem 2rem}
.t1o-title{padding:0 1.75rem 1.5rem}
.t1o-title h1{--fit-max:11rem}
.t1o-big{font-size:clamp(4rem,7.6vw,9rem)}
.t1o-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
.t1o-card{--text:6rem}
.t1o-card-text{padding:.5rem 1.25rem .875rem}
.t1o-card-name{-webkit-line-clamp:1;font-size:1rem}
.t1o-card-sizes{gap:0 .75rem;font-size:.9375rem;line-height:1.375rem}
.t1o-card-price{font-size:min(1.375rem,(25vw - 6.75rem)/(var(--chars)*.6))}
.t1o-card-price small{font-size:.75rem}
.t1o-more{min-height:7rem!important;padding-inline:2rem;font-size:2.25rem}
.t1o-more .material-symbols-outlined{font-size:2.75rem}
}
@media (min-width:768px) and (max-width:1023px){
.t1o-card{--text:6.75rem}
.t1o-card-text{padding-inline:1rem}
.t1o-card-name{-webkit-line-clamp:2;font-size:.9375rem}
}
@media (min-width:1024px) and (hover:hover){
.t1o-card-worn{display:block;opacity:0}
.t1o-card:hover .t1o-card-worn{opacity:1}
.t1o-card-sizes{transition:opacity .15s}
.t1o-card:hover:has(.t1-swift) .t1o-card-sizes{opacity:0}
.t1o-card:hover .t1o-card-photo img{scale:1.04}
.t1o-card:hover .t1o-card-name{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.3em}
.t1o-more:hover{background:color-mix(in srgb,var(--bk-ink) 86%,black)}
}
${SHELF_RULES}
${SHORT_ROW}
${FIRST_ROW}
`;

const BANDS = `
.t1o-rooms{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.t1o-room{--band:clamp(4.75rem,24vw,7rem);--pad:.625rem;display:flex;flex-direction:column;min-width:0;background:var(--tile);color:var(--word)}
.t1o-room:nth-child(3n+1){--tile:var(--bk-surface-alt);--word:${TOMATO_WORDS}}
.t1o-room:nth-child(3n+2){--tile:${TOMATO};--word:${ON_TOMATO}}
.t1o-room:nth-child(3n){--tile:var(--bk-ink);--word:var(--bk-surface)}
.t1o-room-photo{position:relative;flex:1;aspect-ratio:4/5;overflow:hidden;background:var(--bk-surface)}
.t1o-room-photo img{transition:scale .9s cubic-bezier(.2,.7,.2,1)}
.t1o-room-word{--line:${lead(1.16)};--fit-max:calc((var(--band) - 1.25rem) / var(--stack) / var(--line));flex:none;position:relative;display:grid;align-content:center;height:var(--band);padding-inline:var(--pad);font-weight:900;line-height:var(--line)}
.t1o-room-word small{position:absolute;top:.75rem;inset-inline-end:var(--pad);font-size:.875rem;font-weight:700}
.t1o-room:focus-visible{outline:4px solid var(--bk-ink);outline-offset:-4px;z-index:1}
@media (max-width:1023px){
.t1o-room:first-child:nth-last-child(odd){grid-column:1/-1;--band:clamp(6rem,31vw,9rem);--pad:1rem}
.t1o-room:first-child:nth-last-child(odd) .t1o-room-photo{aspect-ratio:1}
.t1o-room:first-child:nth-last-child(odd) .t1o-room-photo img{object-position:50% 25%}
}
@media (min-width:1024px){
.t1o-rooms{grid-template-columns:repeat(var(--cols),minmax(0,1fr))}
.t1o-room{--band:clamp(9rem,calc(46vw / var(--cols)),17rem);--pad:clamp(1rem,1.8vw,2rem)}
.t1o-room-word{--fit-max:calc((var(--band) - 2.5rem) / var(--stack) / var(--line))}
.t1o-room-photo{max-height:calc(100svh - var(--band) - 1.5rem)}
.t1o-room:only-child .t1o-room-photo{aspect-ratio:21/9}
.t1o-room:hover .t1o-room-photo img{scale:1.05}
}
.t1o-scene{position:relative;overflow:clip;background:var(--bk-surface);color:var(--bk-ink)}
.t1o-scene-photo{position:relative;aspect-ratio:11/10;overflow:hidden}
${night()}{content:"";position:absolute;inset:45% 0 0;background:linear-gradient(transparent,var(--bk-surface) 92%)}
.t1o-scene-photo img{object-position:var(--focus,50%) 30%}
.t1o-scene-title{--fit-max:min(9rem,30vw);position:relative;margin-top:calc(min(9rem,30vw) * -.52);padding-inline:.75rem;color:${TOMATO_WORDS};font-weight:900;line-height:${lead(1.24)}}
.t1o-scene-stack{display:none}
.t1o-scene[data-floor]{display:grid;grid-template:87vw auto/minmax(0,1fr)}
[data-floor]>.t1o-scene-photo{grid-area:1/1/3/2;aspect-ratio:auto;background:#f0c4c6}
[data-floor]>.t1o-scene-photo img{height:107.8vw!important;object-position:var(--focus,50%) 0}
[data-floor]>.t1o-scene-title{grid-area:2/1;margin:0;padding-bottom:.75rem}
.t1o-scene-worn{padding:0 1rem 1rem}
.t1o-scene-row{display:flex;align-items:center;gap:.875rem;min-height:5rem;font-size:1rem;font-weight:600}
.t1o-scene-row bdi{font-weight:800}
.t1o-scene-pic{position:relative;flex:none;width:3.5rem;height:4rem;overflow:hidden;background:var(--bk-surface-alt)}
.t1o-scene-sum{min-height:3.5rem;font-size:1.25rem;font-weight:800}
.t1o-scene-go{display:flex;align-items:center;justify-content:space-between;min-height:4.75rem;padding-inline:1rem;background:var(--bk-ink);color:var(--bk-surface);font-size:1.375rem;font-weight:800}
.t1o-scene-go:focus-visible{outline:3px solid currentColor;outline-offset:-6px}
.t1o-scene-row:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
@media (min-width:1024px){
.t1o-scene-photo{aspect-ratio:16/9;width:100%;max-height:max(100svh - 4.5rem,52vw)}
.t1o-scene-title{--fit-max:min(17rem,19vw);margin-top:calc(min(17rem,19vw) * -.62);padding-inline:1.5rem}
[data-side] .t1o-scene-photo img{object-position:var(--focus) 60%}
.t1o-scene[data-floor]{display:block}
[data-floor]>.t1o-scene-photo{aspect-ratio:16/9}
[data-floor]>.t1o-scene-photo img{height:100%!important;object-position:var(--focus,50%) 0}
[data-side] .t1o-scene-title{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
${night("[data-side] ")}{inset:0 0 0 57%;background:linear-gradient(to right,transparent,var(--bk-surface) 26%)}
${night("[data-side=left] ")}{inset:0 57% 0 0;background:linear-gradient(to left,transparent,var(--bk-surface) 26%)}
[data-side] .t1o-scene-stack{--fit-max:calc(min(52vw,56rem) / var(--stack) * .86);position:absolute;z-index:1;inset-block:0;right:0;width:36%;display:grid;align-content:center;padding-inline:clamp(1.25rem,2vw,2.5rem);color:${TOMATO_WORDS};font-weight:900;line-height:.98}
[data-side=left] .t1o-scene-stack{right:auto;left:0}
.t1o-scene-worn{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:0 2rem;padding:1.25rem 2rem}
.t1o-scene-go{min-height:7rem;padding-inline:2rem;font-size:2.25rem}
}
`;

/** The product page and, in it, a piece that is cut out. The `.t1s` outranks
 *  the shared stage. */
const P = "[data-piece-stage=outfit].t1s";
const PIECE = `${P} .t1s-cell[data-cut]`;
/** Clothes; our shoes stand wider than tall. */
const GARMENT = `${PIECE}:not([data-wide])`;
/** The name is on the wall already. */
const NAMED = `${P}:is([data-poster],:has(.t1s-title))`;
const HEARD_ONLY = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";

/** The name stands beside the piece, a word or two to a line. */
const beside = (piece: string) => `
${piece}>.t1s-poster{--line:${lead(1.1)};--fit-max:calc((100cqh - 2rem)/(var(--stack)*var(--line) + var(--gaps)*var(--t1s-gap) + .3));display:grid;align-content:center;width:calc(100cqw - 2.6*var(--edge) - var(--side)*var(--solid));height:100cqh;margin-bottom:-100cqh;margin-inline-start:var(--edge);padding:0}
${piece} .t1s-poster-lines{display:none}
${piece} .t1s-poster-stack{display:grid}
${piece}>.t1s-photo{flex:none;width:var(--side);height:var(--side);margin:auto;margin-inline-end:calc(var(--edge) - var(--side)*(1 - var(--solid))/2)}
`;

/** The product page: the piece in the pink room with its whole name over it,
 *  or beside it where there is room; the shop's words on burgundy. On a
 *  computer the one wall stands behind everything, and the buying side is a
 *  pale block at its foot, no taller than what it holds. Everything is said
 *  once: the wall has the name, the panel the price, and on a phone the bar
 *  has the price.
 *  `--solid` is how much of its photo's width a piece fills, `--side` the
 *  side of that photo, `--top` where in it a pair of shoes begins. */
const STAGE = `
[data-piece-stage=outfit]{--line:${lead(1)};--t1s-gap:.24;--t1s-ring:var(--bk-surface-alt);background:var(--bk-surface-alt)}
[data-piece-stage=outfit] .t1s-poster{color:${TOMATO_WORDS};font-weight:900;-webkit-text-stroke:.5px}
[data-piece-stage=outfit] .t1s-poster .fit{line-height:var(--line)}
[data-piece-stage=outfit] .t1s-cell{background:var(--bk-surface)}
[data-piece-stage=outfit] .t1s-cell:is([data-cut],[data-bare]){${room("m", "50% 100%")}}
[data-piece-stage=outfit] .t1s-photos>dialog{${room("m", "50% 100%")}}
${PIECE}{container-type:size;--solid:.76}
${PIECE}[data-slim]{--solid:.5}
${PIECE}>*{--edge:clamp(1.25rem,2.4cqw,2.75rem);--side:min(100cqh - 1.5rem,60cqw/var(--solid))}
${PIECE}>.t1s-poster{--fit-max:11cqh;position:relative;inset:auto;display:block;padding:.75rem .75rem 0;text-align:center}
${PIECE} .t1s-poster-lines{display:block}
${PIECE} .t1s-poster-stack{display:none}
${PIECE}>.t1s-photo{margin-top:.5rem}
${PIECE}>:where(.t1s-poster[data-low])+.t1s-photo{margin-top:1.125rem}
${PIECE}[data-wide]{--top:.36}
${PIECE}[data-tall]{--top:.15}
${PIECE}[data-wide]>*{--side:min(118cqw,92cqh)}
${PIECE}[data-tall]>*{--side:min(110cqw,82cqh)}
${PIECE}[data-wide]>.t1s-poster{--feet:.5;--fit-max:calc((100cqh - var(--side)*(.92 - var(--top)) - 1.25rem)/(var(--rows)*var(--line) + var(--feet)))}
${PIECE}[data-wide]>.t1s-poster[data-low]{--feet:1.1}
${PIECE}[data-wide]>.t1s-photo{position:absolute;inset:auto 0 calc(var(--side)*-.08);width:var(--side);height:var(--side);margin:0 calc((100cqw - var(--side))/2)}
@container (min-aspect-ratio:3/4){${beside(`${PIECE}[data-slim]`)}${PIECE}[data-slim]>*{--side:min(100cqh - 1.5rem,52cqw/var(--solid))}}
@container (min-aspect-ratio:1/1){${beside(GARMENT)}${PIECE}[data-slim]>*{--side:min(100cqh - 1.5rem,60cqw/var(--solid))}}
[data-piece-stage=outfit] .t1s-name{color:${TOMATO_WORDS}}
[data-piece-stage=outfit] .t1s-saved,[data-piece-stage=outfit] .t1s-left{color:${TOMATO_INK};font-weight:700}
[data-piece-stage=outfit] :is(.t1-opt,.t1s-colour){background-color:var(--bk-surface)}
[data-piece-stage=outfit] .t1s-colours:not([data-pictured])>.t1s-colour:not([aria-pressed=true]){box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--bk-ink) 24%,transparent)}
[data-piece-stage=outfit] .t1-opt[aria-pressed=true]{background:var(--bk-ink);color:var(--bk-surface)}
${P} .t1s-ask .t1-opts:not([data-wide]):has(>:nth-child(-n+5):last-child){grid-template-columns:repeat(auto-fit,minmax(3.5rem,1fr))}
[data-piece-stage=outfit] .t1s-words{${CLOTH};--on:var(--bk-words-on-secondary,var(--bk-surface));color:var(--on)}
[data-piece-stage=outfit] .t1s-words>*{--bk-ink:var(--on);--bk-ink-soft:var(--on);--bk-surface-alt:color-mix(in srgb,var(--bk-secondary) 82%,#fff);--bk-divider:color-mix(in srgb,var(--on) 35%,transparent)}
@media (max-width:1023px){
${P}[data-asks]{--peek:12.75rem}
${P}[data-poster][data-asks]{--peek:calc(8rem + var(--offer,0rem))}
${P}[data-poster]:has(.t1s-ask~.t1s-ask){--peek:calc(13.25rem + var(--offer,0rem))}
${P}:has(.t1s-top s){--offer:2.25rem}
${P}[data-poster] :is(.t1s-name,.t1s-top:not(:has(s))){${HEARD_ONLY}}
${P}[data-poster] .t1s-price{flex:1;flex-direction:row;align-items:baseline}
${P}[data-poster] .t1s-ask{margin-top:.5rem}
${P}[data-poster] .t1s-ask-name:not(:has(button)){min-height:2.25rem}
}
@media (min-width:640px) and (max-width:1023px){
${P} .t1s-title:nth-child(2){container-type:size;display:grid;align-content:center;flex:none;width:50%;${room("d", "50% 60%")}}
${P} .t1s-title .t1s-poster{--fit-max:calc((100cqh - 2rem)/(var(--stack)*var(--line) + var(--gaps)*var(--t1s-gap) + .3));padding-inline:1rem}
${P} .t1s-title .t1s-poster-lines{display:none}
${P} .t1s-title .t1s-poster-stack{display:grid}
${P}:has(.t1s-title:nth-child(2)) .t1s-name{${HEARD_ONLY}}
}
@media (prefers-reduced-motion:no-preference){
[data-piece-stage=outfit] .t1s-photos:not([data-led]) .t1s-cell[data-cut]:first-child .t1s-photo{--from:0,-5%;animation:t1o-in 1s linear(0,.32 9%,.78 20%,1.03 31%,1.06 38%,1.02 52%,.995 66%,1) backwards}
}
@media (min-width:1024px){
${P}{isolation:isolate}
${P}::before{content:"";grid-area:1/1/2/-1;position:sticky;top:calc(var(--top) - var(--over,0px));z-index:-1;height:calc(var(--h) + var(--over,0px) + var(--t1-promo,0px));${room("d", "50% 60%")}}
${P} .t1s-photos>dialog{${room("d", "50% 60%")}}
${P} .t1s-cell:first-child:is([data-cut],[data-bare]),${P} .t1s-title{background:none}
${P} .t1s-say{flex:0 1 auto;margin-top:auto;background:var(--bk-surface-alt)}
[data-piece-stage=outfit] .t1s-title{--line:${lead(1.1)}}
[data-piece-stage=outfit] .t1s-title .t1s-poster{padding-inline:clamp(.75rem,1.4vw,1.5rem)}
[data-piece-stage=outfit] .t1s-name{color:inherit}
${NAMED} .t1s-name{${HEARD_ONLY}}
${P} .t1s-price{font-size:clamp(1.75rem,2.7vw,3rem);line-height:1.35}
${NAMED} .t1s-price{margin-top:0}
${P} .t1s-asks{margin-top:0}
${P} .t1s-notes{order:1;flex:0 1 8.875rem}
${P} .t1s-ask .t1-opt{min-height:clamp(2.75rem,9svh,6rem)}
${P} .t1s-ask:has(>.t1-opts>:nth-child(6)) .t1-opt{min-height:clamp(2.75rem,6svh,4rem)}
${P} .t1s-colour{min-height:clamp(2.75rem,11svh,7rem)}
${P} .t1s-bar .t1-go{--say:clamp(1.125rem,1.6vw,1.75rem)}
${P} .t1s-bar .t1-go>bdi{display:none}
}
`;

/** The end of every page is the inside of a collar: under the hem hang the
 *  neck label, with the shop's name woven on it, and the care labels with the
 *  links. On a phone the care labels have a hem of their own, and one that
 *  stands below another is sewn in behind it. */
const COLLAR = `
${ROOT} .t1-foot{--foot:var(--bk-secondary);--on-foot:var(--bk-words-on-secondary,var(--bk-on-secondary));--foot-go:${TOMATO};--on-foot-go:${ON_TOMATO};${CLOTH}}
.t1-foot .t1-foot-main{padding-top:0}
.t1-foot .t1-foot-main::before{${HEM};margin:0 -1rem -.75rem}
.t1-foot .t1-foot-word{${LABEL};padding:1.75rem 1.25rem 1rem;color:${TOMATO_WORDS};text-align:center}
.t1-foot .t1-foot-word[data-hangs]{padding-block:.25rem 1.75rem}
${ROOT}[data-bk-scheme=dark] .t1-foot .t1-foot-word{color:inherit}
${ROOT}[data-bk-scheme=dark] .t1-foot .t1-foot-word>.fit{color:var(--t1o-on-patch)}
.t1-foot .t1-foot-cols{margin-bottom:0}
.t1-foot .t1-foot-cols::before{${HEM};column-span:all;margin:0 -1rem -.75rem}
.t1-foot .t1-foot-cols>nav{${LABEL};position:relative;margin-bottom:1.25rem;padding:2rem 1rem .75rem}
.t1-foot .t1-foot-cols>nav+nav{margin-top:-1.75rem}
${[1, 2, 3, 4].map((n) => `.t1-foot-cols>nav:nth-of-type(${n}){z-index:${8 - n}}`).join("")}
@media (min-width:1024px){
.t1-foot .t1-foot-main::before{grid-column:1/-1;margin-inline:-2rem}
.t1-foot .t1-foot-word{padding:2.75rem 2rem 1.75rem}
.t1-foot .t1-foot-word[data-hangs]{padding-block:.25rem 2.75rem}
.t1-foot .t1-foot-cols{align-items:start;align-content:start;gap:1.5rem}
.t1-foot .t1-foot-cols::before{content:none}
.t1-foot .t1-foot-cols>nav,.t1-foot .t1-foot-cols>nav+nav{margin:0;padding:2.5rem 1.5rem 1.25rem}
}
`;

const CHROME = `
.t1-head{--count:${TOMATO};--on-count:${ON_TOMATO};--menu:var(--bk-ink);--on-menu:var(--bk-surface)}
[data-bk-scheme=dark] .t1-head{--menu:var(--bk-surface-alt);--on-menu:var(--bk-ink)}
.t1-head .t1-menu-photo img:is([src*="t1_outfit%2Fp"],[src*="t1_outfit/p"]){padding:.375rem;object-fit:contain}
${shopCss(OPEN)}
.t1o-builder[data-lead]{padding-top:1rem}
${OPEN} .t1o-builder[data-lead]{--top:0px;padding-top:3.5rem}
@media (min-width:1024px){
.t1o-builder[data-lead]{--lay:1.25rem;padding-top:0}
${OPEN} .t1o-builder[data-lead]{--top:0px;--lay:4.5rem;padding-top:0}
${OPEN} .t1-head-lead{width:calc(clamp(21.25rem,29vw,32.5rem) - 3.5rem)}
}
@media (min-width:1024px) and (max-width:1199px){${OPEN} .t1-head-nav{visibility:hidden}}
`;

/** The shared sections in the look's clothes: product, cart, checkout,
 *  search, thank-you, tracking and the policy pages. */
const SHARED = `
${ROOT}{--bk-radius-pill:0px!important;--bk-divider:color-mix(in srgb,var(--bk-ink) 38%,transparent)!important}
${ROOT} .rounded-full,${ROOT} [class*="rounded-["],${ROOT} .rounded-2xl,${ROOT} .rounded-xl,${ROOT} .rounded-bk-pill{border-radius:0!important}
${ROOT} [data-section-type=announcement_bar]>div{background:var(--bk-ink)!important;color:var(--bk-surface)!important;border:0!important}
${ROOT}[data-bk-scheme=dark] [data-section-type=announcement_bar]>div{background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important}
`;

const sheet = (...parts: string[]) => parts.join("").replace(/\n/g, "");
const PIECES_CSS = sheet(FIT_CSS, PROMO_CSS, PIECES, BUILDER, GRID, BANDS, STAGE);
const SHOP_CSS = sheet(titleFace(1.16), CHROME, COLLAR, SHARED, OUTFIT_PAGES);

export function OutfitStyle() {
  return (
    <style href="bk-t1_outfit" precedence="bk-sections">
      {PIECES_CSS}
    </style>
  );
}

export function OutfitShopStyle() {
  return (
    <>
      <OutfitStyle />
      <style href="bk-t1_outfit-shop" precedence="bk-sections">
        {SHOP_CSS}
      </style>
    </>
  );
}
