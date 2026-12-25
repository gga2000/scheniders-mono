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

export const TOMATO = "var(--bk-accent,#d92b14)";
/** Tomato as small words: darker, so it reads on the pinks. */
const TOMATO_INK = `color-mix(in srgb,${TOMATO} 78%,var(--bk-ink))`;
const ROOT = "[data-store-root]";

/** The room the look stands in. The files are maps of light, not colour
 *  (hard-light over the shop's own surface), so a merchant's palette paints
 *  the room too. */
export const room = (file: "m" | "d", at: string) =>
  `background:var(--bk-surface) url(/looks/t1/outfit-room-${file}.webp) ${at}/cover;background-blend-mode:hard-light`;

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
    .join()}){--tile:var(--bk-surface-alt)}`;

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

/** What the pieces are painted with, wherever they stand. */
const PIECES = `:is(.t1o-builder,.t1o-box,.t1o-rooms,.t1o-scene,[data-piece-stage=outfit]){--t1o-pale:color-mix(in srgb,var(--bk-surface-alt) 48%,#fff);--t1-go:${TOMATO};--t1-on-go:#fff;--t1-sheet:var(--t1o-pale);--t1-opt:var(--bk-surface-alt);--t1-title-weight:900}
`;

/** A page that opens in the pink room, on the builder, on a cut-out piece or
 *  on the thanks: the header lies over it. */
const OPEN = `${ROOT}:has(>main>div:first-child :is([data-outfit-builder][data-lead],[data-piece-stage=outfit][data-poster],[data-dressed=thanks],[data-dressed=track]))`;

const BUILDER = `
.t1o-builder{--top:3.5rem;--bar:4.5rem;--line:.86;position:relative;isolation:isolate;display:flex;flex-direction:column;height:calc(100svh - var(--t1-promo,0px) - var(--top));min-height:30rem;overflow:clip;color:var(--bk-ink);${room("m", "50% 100%")}}
.t1o-stage{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.t1o-poster{flex:none;font-weight:900;color:${TOMATO};text-align:center;padding-top:.25rem}
.t1o-poster .fit{line-height:var(--line)}
.t1o-poster-lines{display:block;padding-inline:.5rem}
.t1o-poster-stack{display:none}
.t1o-figure{position:relative;flex:1;min-height:0;container-type:size;margin-top:-5.5vw}
.t1o-strips{--W:min(calc(100cqh / 1.795),92cqw);--P:calc(50cqw + var(--W) * .29 - 1rem);position:absolute;inset:auto 0 0}
.t1o-floor{position:absolute;inset:auto 0 -1.5%;margin-inline:auto;width:calc(var(--W) * .9);height:9%;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--bk-ink) 46%,transparent),transparent)}
.t1o-strip{position:relative;z-index:calc(4 - var(--row));display:flex;min-width:0;height:calc(var(--W) * var(--r));overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;user-select:none;-webkit-user-select:none}
.t1o-strip::-webkit-scrollbar,.t1o-thumbs::-webkit-scrollbar{display:none}
.t1o-strip[data-strip="1"]{margin-top:calc(var(--W) * -.27)}
.t1o-strip[data-strip="2"]{margin-top:calc(var(--W) * -.235)}
.t1o-ghosts{flex:none;width:calc((100% - var(--P)) / 2);display:flex;overflow:hidden;cursor:pointer}
.t1o-ghosts[data-side=before]{justify-content:flex-end}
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
.t1o-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:.8125rem;font-weight:500;line-height:1.4}
.t1o-price{font-size:1.125rem;font-weight:800;line-height:1.5}
.t1o-price small{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1o-cost{display:flex;align-items:center;justify-content:space-between}
.t1o-next{display:flex}
.t1o-next::after{content:"";position:absolute;inset:0}
.t1o-sizes{display:none}
.t1o-next:focus-visible::after,.t1o-name:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1o-thumbs{display:none}
.t1o-bar{display:flex;height:var(--bar)}
.t1o-shuffle{flex:none;display:grid;place-items:center;width:4.25rem;background:var(--bk-ink);color:var(--bk-surface)}
.t1o-shuffle span{display:block;transition:transform .7s cubic-bezier(.3,1.4,.5,1)}
.t1o-add{flex:1;min-width:0;min-height:4.5rem;width:100%;display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding-inline:1.25rem 1rem;background:${TOMATO};color:#fff;font-size:clamp(.9375rem,4.2vw,1.1875rem);font-weight:800;line-height:1.3;text-align:start;text-wrap:balance;transition:background-color .15s}
.t1o-add:hover{background:color-mix(in srgb,${TOMATO} 88%,black)}
.t1o-add:focus-visible,.t1o-shuffle:focus-visible{outline:3px solid var(--bk-surface);outline-offset:-7px}
.t1o-total{flex:none;font-size:clamp(1.5rem,6.6vw,2rem);line-height:1;font-weight:900}
.t1o-total small{font-size:.5em}
[data-shape=board]{--line:1.26;height:auto;min-height:0}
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
.t1o-poster{position:absolute;inset:0;display:grid;align-content:center;padding:0 0 1.5rem}
.t1o-poster-lines{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1o-poster-stack{display:grid;--fit-max:calc((var(--h) - 1rem) / var(--stack) / var(--line))}
.t1o-figure{position:absolute;inset:1.75rem 0 1rem;margin:0}
.t1o-strips{--P:100cqw}
.t1o-panel{--row-h:calc((var(--h) - var(--bar) - var(--lay,0px)) / var(--rows));--t:min(calc((var(--panel) - 5.5rem) / 4),calc(var(--row-h) - 4.25rem));grid-area:1/1;display:flex;flex-direction:column;padding-top:var(--lay,0px);background:var(--bk-surface-alt)}
.t1o-rows{flex:1;min-height:0;height:auto;padding:0;grid-template:repeat(var(--rows),minmax(0,1fr))/minmax(0,1fr)}
.t1o-row{display:flex;flex-direction:column;justify-content:center;gap:.625rem;padding:0 2rem}
.t1o-row+.t1o-row{border-top:1px solid var(--bk-divider)}
.t1o-who{flex-direction:row;align-items:baseline;justify-content:space-between;gap:1rem}
.t1o-name{display:block;white-space:nowrap;text-overflow:ellipsis;font-size:clamp(1.0625rem,1.35vw,1.375rem);font-weight:700}
.t1o-name:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.3em}
.t1o-price{font-size:clamp(1rem,1.2vw,1.1875rem);font-weight:500}
.t1o-price small{position:static;width:auto;height:auto;clip-path:none}
.t1o-cost{display:contents}
.t1o-next{display:none}
.t1o-sizes{display:flex;flex-wrap:wrap;gap:0 .75rem;height:1.5em;overflow:hidden;font-size:1rem}
.t1o-row:has(.t1o-sizes) .t1o-name{font-size:clamp(1.25rem,1.9vw,2rem)}
.t1o-thumbs{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:var(--t);justify-content:start;gap:.5rem;overflow-x:auto;scrollbar-width:none}
.t1o-thumbs button{position:relative;aspect-ratio:1;overflow:hidden;background:var(--bk-surface);transition:background-color .2s}
.t1o-thumbs button::after{content:"";position:absolute;inset:auto 0 0;height:4px;background:${TOMATO};transform:scaleX(0);transition:transform .35s cubic-bezier(.2,.7,.2,1)}
.t1o-thumbs button:hover,.t1o-thumbs [aria-pressed=true]{background:color-mix(in srgb,var(--bk-surface-alt) 25%,#fff)}
.t1o-thumbs [aria-pressed=true]::after{transform:none}
.t1o-thumbs button:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1o-add{min-height:5.25rem;padding-inline:clamp(1.25rem,1.7vw,2rem) clamp(.875rem,1.2vw,1.25rem);font-size:clamp(1rem,1.25vw,1.375rem)}
.t1o-total{font-size:clamp(1.5rem,2vw,2.375rem)}
.t1o-shuffle{width:clamp(4.25rem,5.6vw,6rem)}
[data-shape=board] .t1o-stage{display:flex}
[data-shape=board] .t1o-poster{position:relative;display:block;padding:var(--lay,0px) 0 0;--fit-max:calc(var(--h) * .26)}
[data-shape=board] .t1o-poster-lines{position:static;width:auto;height:auto;clip-path:none;padding-inline:1.5rem}
[data-shape=board] .t1o-poster-stack{display:none}
[data-shape=board] .t1o-figure{position:relative;inset:auto;flex:1;min-height:0;margin-top:-.75vw}
[data-shape=board] [data-many] .t1o-plate{width:100%}
[data-shape=board] [data-side=after]{width:0}
[data-shape=board] .t1o-strips{position:absolute;inset:0;height:auto!important;min-height:0;grid-template:minmax(0,1fr)/repeat(var(--rows),minmax(0,1fr))!important}
[data-shape=board] [data-strip="0"]{grid-row:auto!important}
[data-outfit-builder="1"] .t1o-stage{flex-direction:row}
[data-outfit-builder="1"] .t1o-poster{--line:1;--fit-max:calc((var(--h) - var(--lay,0px)) / var(--stack) / var(--line));flex:1;min-width:0;display:grid;align-content:center;padding:0 1rem}
[data-outfit-builder="1"] .t1o-poster-lines{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
[data-outfit-builder="1"] .t1o-poster-stack{display:grid}
[data-outfit-builder="1"] .t1o-figure{flex:none;width:min(52%,calc(var(--h) * .8));margin:0}
[data-outfit-builder="1"] .t1o-row{justify-content:flex-end;padding-bottom:2rem}
[data-outfit-builder="1"] .t1o-who{flex-direction:column;gap:.25rem}
[data-outfit-builder="1"] .t1o-name{font-size:clamp(1.5rem,2.4vw,2.5rem);white-space:normal;line-height:1.35}
}
`;

/** The catalogue's last row, when it is short: the footer's burgundy steps up
 *  into the places left over, two to a row on a phone and four on a computer. */
const SHORT_ROW = `
@media (max-width:767px){
.t1o-grid:not([data-layer=cards]):has(>.t1o-card:last-child:nth-child(odd))::after{content:"";background:var(--bk-secondary)}
}
@media (min-width:768px){
.t1o-grid:not([data-layer=cards]):has(>.t1o-card:last-child:not(:nth-child(4n)))::after{content:"";background:var(--bk-secondary);grid-column:4/-1}
.t1o-grid:not([data-layer=cards]):has(>.t1o-card:last-child:nth-child(4n+2))::after{grid-column:3/-1}
.t1o-grid:not([data-layer=cards]):has(>.t1o-card:last-child:nth-child(4n+1))::after{grid-column:2/-1}
}
`;

const GRID = `
section:has(>.t1o-box){padding-inline:0;padding-bottom:0}
.t1o-box{--t1-tab:color-mix(in srgb,var(--bk-ink) 74%,var(--bk-surface));--t1-tab-on:${TOMATO}}
.t1o-box [data-catalog-grid]>:not(.t1o-grid){padding-inline:1rem}
${catalogCss(".t1o-box")}
.t1o-head{padding:0 1rem 1.25rem}
.t1o-big{font-size:clamp(2.75rem,14vw,4.25rem);font-weight:900;line-height:1.2;text-wrap:balance}
.t1o-sub{max-width:34rem;margin-top:.25rem;font-size:1rem;font-weight:500;line-height:1.6}
.t1o-title{padding:.25rem .75rem 1.25rem;color:${TOMATO}}
.t1o-title h1{--fit-max:6.5rem;font-weight:900;line-height:1.2}
.t1o-title .t1o-sub{padding-inline:.25rem;color:var(--bk-ink)}
.t1o-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:dense}
.t1o-card{--text:6rem;--t1-swift-at:var(--text);position:relative;display:flex;flex-direction:column;min-width:0;background:var(--tile);color:var(--bk-ink)}
.t1o-card-photo{position:relative;flex:1;min-height:0;aspect-ratio:5/6;overflow:hidden}
.t1o-card-photo img{transition:scale .7s cubic-bezier(.2,.7,.2,1),opacity .3s}
.t1o-card-photo[data-cut]>img:first-child{object-fit:contain;padding:9% 7% 0}
.t1o-card-worn{display:none}
.t1o-card-blank{position:absolute;inset:0;display:grid;align-content:center;padding:1rem .75rem 0;color:${TOMATO};font-weight:900;line-height:1.15}
.t1o-card-text{flex:none;display:flex;flex-direction:column;justify-content:flex-end;height:var(--text);padding:0 .875rem .625rem}
.t1o-card-line{padding-inline-end:2rem}
.t1o-card-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:.875rem;font-weight:500;line-height:1.45}
.t1o-card-name::after{content:"";position:absolute;inset:0;z-index:1}
.t1o-card-name:focus-visible{outline:none}
.t1o-card-name:focus-visible::after{outline:3px solid var(--bk-ink);outline-offset:-4px}
.t1o-card-line{display:flex;flex-wrap:wrap;align-items:center;gap:0 .625rem;height:1.75rem;overflow:hidden;font-size:.8125rem}
.t1o-card-line b{font-weight:700;color:${TOMATO_INK}}
.t1o-card-price{font-size:1.1875rem;font-weight:800;line-height:1.75rem}
.t1o-card-price small{margin-inline-start:.25rem;font-size:.6875rem;font-weight:500}
.t1o-card-plus{position:absolute;inset-inline-end:.25rem;bottom:.125rem}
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
.t1o-card{--text:5.25rem}
.t1o-card-text{padding:0 1.25rem .875rem}
.t1o-card-name{-webkit-line-clamp:1;font-size:1rem}
.t1o-card-price{font-size:1.375rem}
.t1o-card-price small{font-size:.75rem}
.t1o-card-plus{inset-inline-end:.625rem;bottom:.375rem}
.t1o-more{min-height:7rem!important;padding-inline:2rem;font-size:2.25rem}
.t1o-more .material-symbols-outlined{font-size:2.75rem}
}
@media (min-width:1024px) and (hover:hover){
.t1o-card-worn{display:block;opacity:0}
.t1o-card:hover .t1o-card-worn{opacity:1}
.t1o-card:hover .t1o-card-photo img{scale:1.04}
.t1o-card:hover .t1o-card-name{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.3em}
.t1o-more:hover{background:color-mix(in srgb,var(--bk-ink) 86%,black)}
}
${SHELF_RULES}
${SHORT_ROW}
`;

const BANDS = `
.t1o-rooms{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.t1o-room{--band:clamp(4.75rem,24vw,7rem);--pad:.625rem;display:flex;flex-direction:column;min-width:0;background:var(--tile);color:var(--word)}
.t1o-room:nth-child(3n+1){--tile:var(--bk-surface-alt);--word:${TOMATO}}
.t1o-room:nth-child(3n+2){--tile:${TOMATO};--word:var(--bk-surface-alt)}
.t1o-room:nth-child(3n){--tile:var(--bk-ink);--word:var(--bk-surface)}
.t1o-room-photo{position:relative;flex:1;aspect-ratio:4/5;overflow:hidden;background:var(--bk-surface)}
.t1o-room-photo img{transition:scale .9s cubic-bezier(.2,.7,.2,1)}
.t1o-room-word{--line:1.16;--fit-max:calc((var(--band) - 1.25rem) / var(--stack) / var(--line));flex:none;position:relative;display:grid;align-content:center;height:var(--band);padding-inline:var(--pad);font-weight:900;line-height:var(--line)}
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
.t1o-scene-photo img{object-position:var(--focus,50%) 30%}
.t1o-scene-title{--fit-max:min(9rem,30vw);position:relative;margin-top:calc(min(9rem,30vw) * -.52);padding-inline:.75rem;color:${TOMATO};font-weight:900;line-height:1.24}
.t1o-scene-stack{display:none}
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
[data-side] .t1o-scene-title{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
[data-side] .t1o-scene-stack{--fit-max:calc(min(52vw,56rem) / var(--stack) * .86);position:absolute;inset-block:0;right:0;width:36%;display:grid;align-content:center;padding-inline:clamp(1.25rem,2vw,2.5rem);color:${TOMATO};font-weight:900;line-height:.98}
[data-side=left] .t1o-scene-stack{right:auto;left:0}
.t1o-scene-worn{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:0 2rem;padding:1.25rem 2rem}
.t1o-scene-go{min-height:7rem;padding-inline:2rem;font-size:2.25rem}
}
`;

/** The product page: the piece in the pink room with its name behind it, the
 *  buying side on the pale pink, and the shop's words on burgundy. */
const STAGE = `
[data-piece-stage=outfit]{--line:.92;--t1s-ring:var(--bk-surface-alt);background:var(--bk-surface-alt)}
[data-piece-stage=outfit] .t1s-poster{color:${TOMATO};font-weight:900}
[data-piece-stage=outfit] .t1s-poster .fit{line-height:var(--line)}
[data-piece-stage=outfit] .t1s-poster-lines{padding:.875rem .5rem 0}
[data-piece-stage=outfit] .t1s-cell{background:var(--bk-surface)}
[data-piece-stage=outfit] .t1s-cell:is([data-cut],[data-bare]){${room("m", "50% 100%")}}
[data-piece-stage=outfit] [data-cut]>.t1s-photo{margin-top:-9vw}
[data-piece-stage=outfit] [data-cut] img{padding:0 4% 2%}
[data-piece-stage=outfit] .t1s-name{color:${TOMATO}}
[data-piece-stage=outfit][data-poster] .t1s-name{color:inherit}
[data-piece-stage=outfit] .t1s-saved,[data-piece-stage=outfit] .t1s-left{color:${TOMATO_INK};font-weight:700}
[data-piece-stage=outfit] :is(.t1-opt,.t1s-colour){background-color:var(--bk-surface)}
[data-piece-stage=outfit] .t1-opt[aria-pressed=true]{background:var(--bk-ink);color:var(--bk-surface)}
[data-piece-stage=outfit] .t1s-words{--bk-ink:var(--bk-surface-alt);--bk-ink-soft:var(--bk-surface);--bk-surface-alt:color-mix(in srgb,var(--bk-secondary) 82%,#fff);--bk-divider:color-mix(in srgb,var(--bk-surface) 35%,transparent);background:var(--bk-secondary);color:var(--bk-on-secondary,var(--bk-surface))}
@media (prefers-reduced-motion:no-preference){
[data-piece-stage=outfit] .t1s-photos:not([data-led]) .t1s-cell[data-cut]:first-child .t1s-photo{--from:0,-5%;animation:t1o-in 1s linear(0,.32 9%,.78 20%,1.03 31%,1.06 38%,1.02 52%,.995 66%,1) backwards}
}
@media (min-width:1024px){
[data-piece-stage=outfit]{--line:.86}
[data-piece-stage=outfit] .t1s-cell:first-child:is([data-cut],[data-bare]),[data-piece-stage=outfit] .t1s-title{${room("d", "50% 60%")}}
[data-piece-stage=outfit] .t1s-title{--line:1.04}
[data-piece-stage=outfit] .t1s-title .t1s-poster{padding-inline:clamp(.75rem,1.4vw,1.5rem)}
[data-piece-stage=outfit] [data-cut]>.t1s-photo{margin:0}
[data-piece-stage=outfit] .t1s-cell[data-cut]:first-child img{padding:3svh 0 2svh}
[data-piece-stage=outfit] .t1s-name{color:inherit}
}
`;

const CHROME = `
.t1o-header{position:relative;z-index:40;width:100%;color:var(--bk-ink);padding-top:env(safe-area-inset-top,0px)}
.t1o-header::before{content:"";position:absolute;inset:0;background:var(--bk-surface)}
.t1o-header-row{position:relative;z-index:30;display:flex;align-items:center;justify-content:space-between;gap:.5rem;height:3.5rem;padding-inline:1rem .375rem}
.t1o-header-lead{display:flex;flex:none;align-items:center;min-width:0;max-width:calc(100% - 9rem)}
.t1o-word{display:flex;align-items:center;gap:.625rem;min-width:2.75rem;min-height:2.75rem;font-size:1.875rem;font-weight:900;line-height:1.3}
.t1o-word span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.t1o-tools{display:flex;flex:0 1000 auto;min-width:0;align-items:center}
.t1o-langs{display:flex;flex:0 1 auto;flex-wrap:wrap;justify-content:flex-end;min-width:0;height:2.75rem;overflow:hidden}
.t1o-langs::before{content:"";height:2.75rem}
.t1o-ic{position:relative;flex:none;display:inline-grid;place-items:center;min-width:2.75rem;height:2.75rem}
.t1o-lang{padding-inline:.5rem;font-size:.9375rem;font-weight:700}
.t1o-ic:focus-visible,.t1o-word:focus-visible,.t1o-nav a:focus-visible{outline:3px solid currentColor;outline-offset:-3px}
.t1o-count{position:absolute;top:.0625rem;inset-inline-start:.0625rem;min-width:1.25rem;height:1.25rem;padding-inline:.25rem;background:${TOMATO};color:#fff;font-size:.75rem;font-weight:800;line-height:1.25rem;text-align:center;transition:transform .3s cubic-bezier(.3,1.6,.5,1)}
.t1o-count[data-bump=true]{transform:scale(1.35)}
.t1o-nav{display:none}
.t1o-header[data-open]{color:var(--bk-surface)}
.t1o-header[data-open]::before{background:var(--bk-ink)!important;animation:none!important}
.t1o-menu{background:var(--bk-ink);color:var(--bk-surface);padding-bottom:env(safe-area-inset-bottom,0px)}
.t1o-menu a:focus-visible,.t1o-menu button:focus-visible{outline:3px solid currentColor;outline-offset:-4px}
.t1o-menu .t1-menu-word{font-weight:900;line-height:1.16}
.t1o-menu .t1-menu-photo{background:var(--bk-surface)}
.t1o-menu .t1-menu-links{padding-block:1rem}
.t1o-menu .t1-menu-links a{min-height:3rem;padding-inline:1rem;font-size:1.25rem;font-weight:600}
.t1o-menu .t1-menu-links .font-bk-display{min-height:4.5rem;font-size:2.5rem;font-weight:900}
.t1o-menu .t1-menu-end{gap:0 1.5rem;padding:0 1rem 1rem;font-weight:700}
.t1o-menu .t1-menu-end :is(a,button){gap:.5rem;min-height:3rem}
.t1o-header .t1-menu-scrim{background:color-mix(in srgb,var(--bk-ink) 45%,transparent)}
${OPEN}>[data-section-type=site_header]{margin-bottom:-3.5rem}
${OPEN} .t1o-builder[data-lead]{--top:0px;padding-top:3.5rem}
${OPEN} [data-piece-stage][data-poster]{--over:var(--top)}
${OPEN} :is([data-dressed=thanks],[data-dressed=track]){--over:var(--o-top)}
@supports (animation-timeline:scroll()){
${OPEN} .t1o-header::before{animation:t1o-solid linear both;animation-timeline:scroll(root);animation-range:0 5rem}
}
@keyframes t1o-solid{from{opacity:0}}
@media (min-width:1024px){
.t1o-header-row{height:4.5rem;padding-inline:2rem 1.25rem}
.t1o-header-lead{flex:0 1 auto;max-width:none}
.t1o-word{font-size:2.25rem;flex:none;max-width:16rem}
.t1o-nav{display:flex;flex-wrap:wrap;overflow:hidden;height:2.75rem;gap:0 1.75rem;margin-inline-start:2.25rem;font-size:1rem;font-weight:500}
.t1o-nav a{display:inline-flex;align-items:center;height:2.75rem}
.t1o-nav a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.4em}
.t1o-tools{gap:.25rem}
.t1o-menu .t1-menu-links{padding-block:1.5rem}
.t1o-menu .t1-menu-links a{min-height:3.5rem;padding-inline:2rem;font-size:1.5rem;font-weight:700}
.t1o-menu .t1-menu-links a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.3em}
.t1o-menu .t1-menu-end{padding:0 2rem 1.5rem}
${OPEN}>[data-section-type=site_header]{margin-bottom:-4.5rem}
${OPEN} .t1o-builder[data-lead]{--top:0px;--lay:4.5rem;padding-top:0}
${OPEN} .t1o-header-lead{width:calc(clamp(21.25rem,29vw,32.5rem) - 3.5rem)}
}
@media (min-width:1024px) and (max-width:1199px){${OPEN} .t1o-nav{visibility:hidden}}
.t1o-footer{background:var(--bk-secondary);color:var(--bk-on-secondary);overflow:hidden}
.t1o-footer a{display:flex;width:fit-content;min-width:2.75rem;align-items:center;min-height:2.75rem;gap:.625rem}
.t1o-footer a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.35em}
.t1o-footer a:focus-visible{outline:3px solid currentColor;outline-offset:2px}
.t1o-footer-main{padding:1.75rem 1rem 2rem;font-size:1rem}
.t1o-footer-word{--fit-max:38vw;margin-inline:-.25rem;font-weight:900;line-height:1.24}
.t1o-footer-reach{padding-block:.75rem 1.5rem}
.t1o-footer-reach>a{min-height:3.25rem;font-size:1.5rem;font-weight:800}
.t1o-footer-social{display:flex;flex-wrap:wrap;gap:0 1.5rem;margin-top:.5rem}
.t1o-footer-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.75rem 1rem}
.t1o-footer-cols h2{margin-bottom:.25rem;font-size:1rem;font-weight:800}
.t1o-footer-end{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.5rem 2rem;padding:1rem 1rem calc(6rem + env(safe-area-inset-bottom,0px));font-size:.875rem}
@media (min-width:1024px){
.t1o-footer-main{display:grid;grid-template:auto 1fr/minmax(0,5fr) minmax(0,7fr);gap:0 clamp(3rem,6vw,8rem);padding:4rem 2rem 3rem}
.t1o-footer-word{--fit-max:min(22vw,46svh);grid-area:1/1}
.t1o-footer-reach{grid-area:2/1;padding-block:1.25rem 0}
.t1o-footer-cols{grid-area:1/2/-1;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));align-content:end;gap:2.5rem}
.t1o-footer-cols h2{font-size:1.125rem}
.t1o-footer-end{padding:1.25rem 2rem 2rem}
}
`;

/** The shared sections in the look's clothes: product, cart, checkout,
 *  search, thank-you, tracking and the policy pages. */
const SHARED = `
${ROOT}{--bk-radius-pill:0px!important;--bk-divider:color-mix(in srgb,var(--bk-ink) 38%,transparent)!important}
${ROOT} [aria-current=step]{background:var(--bk-ink)!important;color:var(--bk-surface)!important}
${ROOT} .rounded-full,${ROOT} [class*="rounded-["],${ROOT} .rounded-2xl,${ROOT} .rounded-xl,${ROOT} .rounded-bk-pill{border-radius:0!important}
${ROOT} [data-section-type=announcement_bar]>div{background:var(--bk-ink)!important;color:var(--bk-surface)!important;border:0!important}
${ROOT} [data-section-type=announcement_bar] .font-label{font-family:var(--bk-font-body);font-size:.8125rem;font-weight:500;letter-spacing:0;text-transform:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee{display:flex;justify-content:center;animation:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span+span,${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span>span:last-child>[aria-hidden]{display:none}
`;

const sheet = (...parts: string[]) => parts.join("").replace(/\n/g, "");
const PIECES_CSS = sheet(FIT_CSS, PROMO_CSS, PIECES, BUILDER, GRID, BANDS, STAGE);
const SHOP_CSS = sheet(CHROME, SHARED);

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
