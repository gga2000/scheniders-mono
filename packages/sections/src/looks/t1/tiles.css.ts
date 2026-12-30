// What was picked, as tiles: how the cart and the order form lay the pieces out
// unless a look has a way of its own. A computer keeps the buying side beside
// the stage, as the home page and the product page do: the pieces fill the
// stage as large tiles, and the title, the money and the one button stay in
// reach in the panel. On the order form the form takes the panel and the same
// pieces stay beside it. A phone shows them one under the other in the cart,
// and in a row over the form.

import { END, HIDE, LINE, NAME, on, PHOTO, place, PRICE, ROOT, WORDS } from "./order-parts";

/** A piece without a photo, or a shop that shows none here: the words have
 *  the whole tile, with the name as its picture. */
const BARE = (line: string) => `
${line}:not(:has(img)){grid-template:minmax(0,1fr) auto/minmax(0,1fr)}
${line}:not(:has(img))>div:nth-last-child(3){display:none}
${line}:not(:has(img))>div:nth-last-child(2){grid-area:1/1}
${line}:not(:has(img))>div:nth-last-child(2)>p:first-child{font-size:clamp(1.375rem,2.2vw,2.75rem);line-height:1.45}
${line}:not(:has(img))>:last-child{grid-area:2/1;flex-direction:row;align-items:center;justify-content:space-between}`;

/** The photo beside the words: the name at the top, the price and the
 *  quantity at the bottom. */
export const BAND = (photo: string) => `
${LINE}{grid-template:minmax(0,1fr) auto/${photo} minmax(0,1fr)}
${PHOTO}{grid-area:1/1/-1/2}
${WORDS}{grid-area:1/2}
${END}{grid-area:2/2;flex-direction:row;align-items:center;justify-content:space-between}
${PRICE}{margin-top:auto}
${BARE(LINE)}`;

/** The same for one tile among upright ones. */
const WIDE = (line: string) => `
${line}{grid-template:minmax(0,1fr) auto/50% minmax(0,1fr)}
${line}>div:nth-last-child(3){grid-area:1/1/-1/2;aspect-ratio:4/5}
${line}>div:nth-last-child(2){grid-area:1/2;padding:1.25rem 1.25rem 0}
${line}>div:nth-last-child(2)>p:last-child{margin-top:auto}
${line}>:last-child{grid-area:2/2;flex-direction:row;align-items:center;justify-content:space-between}
${BARE(line)}`;

/** The photo over the words. */
export const UPRIGHT = (line: string) => `
${line}{grid-template:minmax(0,1fr) auto/minmax(0,1fr) auto}
${line}>div:nth-last-child(3){grid-area:1/1/2/-1}
${line}>div:nth-last-child(2){grid-area:2/1}
${line}>:last-child{grid-area:2/2;flex-direction:column-reverse;align-items:flex-end;justify-content:space-between}
${BARE(line)}`;

/** The same in a tile too narrow for two columns: the words over its whole
 *  width, and under them the price, or what changes the quantity. */
const NARROW = `
@container t1-tile (max-width:22rem) and (max-aspect-ratio:1.15){
${LINE}{grid-template:minmax(0,1fr) auto auto/minmax(0,1fr)}
${WORDS}{padding-inline-end:1rem;padding-bottom:0}
${END}{grid-area:3/1;flex-direction:row;align-items:center;padding:.25rem;padding-inline:var(--o-in,.625rem 1.5rem);padding-bottom:.75rem}
}`;

/** Two tiles in a row, the two tones by turns; an odd count opens with one
 *  that takes the whole row. */
const PAIRS = `
${on("cart", "order")} ul{grid-template-columns:repeat(2,minmax(0,1fr))}
${on("cart", "order")} li:nth-child(4n+3){--tile:var(--o-tile-b)}
${on("cart", "order")} li:nth-child(4n){--tile:var(--o-tile-a)}
${on("cart", "order")} li:first-child:nth-last-child(odd){grid-column:1/-1}
${on("cart", "order")} li:first-child:nth-last-child(odd)~li:nth-child(4n+3){--tile:var(--o-tile-a)}
${on("cart", "order")} li:first-child:nth-last-child(odd)~li:nth-child(4n+1){--tile:var(--o-tile-b)}
`;

const TONES = `
${on("cart", "order")} li{--tile:var(--o-tile-b);background:var(--tile)}
${on("cart", "order")} li:nth-child(odd){--tile:var(--o-tile-a)}
${on("cart")} li>div:first-child:not(:has(img))>div:nth-last-child(2)>p:last-child{margin-top:auto}
`;

const PHONE = `
@media (max-width:1023px){
${on("cart")}>div:first-child{flex-flow:row wrap;align-items:baseline;justify-content:space-between;gap:0 1rem;margin:0;padding:.5rem 1rem .625rem}
${on("cart")} h1{width:auto;font-size:3.25rem;line-height:1.35}
${on("cart")} h1 :is(.fit,.fit>span,.fit>span>span){display:inline;width:auto;inline-size:auto;font-size:inherit;container-type:normal}
${on("cart")} h1 .fit{font-size:min(1em,(100vw - 2rem)/(var(--longest,8)*.52*var(--bk-display-wide,1.15)))}
${on("cart")} h1 .fit::after{content:none}
${on("cart")}>div:first-child>p{font-size:1.0625rem;font-weight:600;white-space:nowrap;color:inherit}
${on("order")}>div{display:flex;padding-inline-end:var(--pad)}
${on("order")}>div>div:first-child{${HIDE}}
${on("order")}>div>div.divide-dashed{flex:1;display:flex;justify-content:space-between;gap:.75rem;min-width:0}
${on("order")}>div>div.divide-dashed>div:last-child,${on("order")}>div>p{${HIDE}}
${on("order")}>div>div.divide-dashed>div{flex:none;align-self:center;padding-block:.5rem}
${on("order")} .divide-dashed .justify-between>span:last-child{white-space:nowrap}
${on("order")} :is(ul,li):not(:has(img)){display:none}
${on("order")} ul:not(:has(img))+div{flex:1;padding-inline-start:var(--pad)}
${on("order")} .divide-dashed .justify-between{flex-direction:column;align-items:flex-start;gap:0;padding:0}
${on("order")} .divide-dashed .justify-between>span{font-size:.875rem;line-height:1.5}
${on("order")} .divide-dashed .justify-between>span:last-child{font-size:1.0625rem}
${on("order")} ul{display:flex;flex:1;min-width:0;overflow:hidden}
${on("order")} li{position:relative;flex:1 1 0;min-width:0;max-width:7rem}
${on("order")} li:first-child{z-index:2}
${on("order")} li:nth-child(2){z-index:1}
${on("order")} li:nth-child(n+4){display:none}
${on("order")} li>div:first-child{display:block;height:100%}
${on("order")} li>div:first-child>div:nth-last-child(3){width:100%;height:100%;min-height:7rem;aspect-ratio:auto;background:var(--tile)}
${on("order")} li>div:first-child>:is(div:nth-last-child(2),span){${HIDE}}
}
@media (max-width:639px){
${BAND("min(43%,100% - 12.5rem)")}
${PHOTO}{aspect-ratio:4/5}
${WORDS}{padding-block:.875rem 0;padding-inline:1rem}
${END}{padding:0;padding-block-end:.375rem;padding-inline:var(--o-in,.375rem 1rem)}
${UPRIGHT(`${on("cart")} li:only-child>div:first-child`)}
${on("cart")} li:only-child>div:first-child>div:nth-last-child(3){aspect-ratio:1}
${on("cart")} li:only-child>div:first-child>div:nth-last-child(2){padding-block:.875rem 1rem;padding-inline:1rem 0}
${on("cart")} li:only-child>div:first-child>:last-child{padding:.5rem;padding-inline:var(--o-in,.625rem)}
${on("cart")} li:only-child>div:first-child>div:nth-last-child(2)>p:last-child{margin-top:0}
}
@media (min-width:640px) and (max-width:1023px){
${PAIRS}
${UPRIGHT(`${on("cart")} li>div:first-child`)}
${PHOTO}{aspect-ratio:1}
${WORDS}{padding-block:1rem 1.125rem;padding-inline:1.25rem 0}
${END}{padding:.75rem .875rem}
${WIDE(`${on("cart")} li:first-child:nth-last-child(odd)>div:first-child`)}
}
`;

const COMPUTER = `
@media (min-width:1024px){
${on("cart")}{display:grid;grid-template-columns:var(--o-panel-w) minmax(0,1fr);min-height:var(--h);background:var(--o-panel)}
${on("cart")}>div:first-child{position:sticky;top:var(--o-top);align-self:start;align-items:stretch;gap:.25rem;margin:0 0 calc(var(--o-under,22rem) + var(--code,0rem) - 9.5rem);padding:1.25rem var(--pad) 0}
${on("cart")} h1 .fit{--fit-max:calc(min(clamp(7rem,32svh,20rem),100svh - var(--o-under,22rem) - var(--code,0rem)) / var(--stack) / var(--line,1))}
${on("cart")}>div:first-child>p{padding-inline:.25rem;font-size:1.25rem;font-weight:600;color:inherit}
:is(${place("cart", "sum")},${place("cart", "group")}){grid-column:1;align-self:end;position:sticky;top:auto;bottom:0;z-index:1}
${PAIRS}
${on("cart", "order")} ul{grid-auto-rows:minmax(14.5rem,1fr);min-height:var(--h)}
${on("cart", "order")} li{container:t1-tile/size}
${UPRIGHT(LINE)}
${WORDS}{padding-block:1rem 1.375rem;padding-inline:1.5rem 0}
${END}{padding:.75rem 1rem 1rem}
${NAME}{font-size:clamp(1.125rem,1.35vw,2.125rem)}
${WORDS}>p:not(:first-child){font-size:clamp(.9375rem,.85vw,1.25rem)}
${on("cart")} li>div:first-child>div:nth-last-child(2)>p:last-child,${on("order")} li>div:first-child>span{font-size:clamp(1.375rem,1.7vw,2.625rem)}
@container t1-tile (min-aspect-ratio:1.15) and (min-width:26rem){
${BAND("min(55cqw,80cqh)")}
${WORDS}{padding:1.25rem 1.5rem 0}
${END}{padding:.25rem;padding-inline:var(--o-in,.625rem 1.5rem)}
}
@container t1-tile (min-width:41rem){
${BAND("min(55cqw,80cqh)")}
${WORDS}{padding:1.25rem 1.5rem 0}
${END}{padding:.25rem;padding-inline:var(--o-in,.625rem 1.5rem)}
}
${NARROW}
${on("order")} li>div:first-child>span:last-child{padding-inline-start:1.5rem}
@container t1-tile (max-height:17rem){${NAME}{-webkit-line-clamp:2}}
${on("cart", "order")} li:only-child>div:first-child>div:nth-last-child(2)>p:first-child{font-size:clamp(1.5rem,2.2vw,2.5rem)}
${on("cart", "order")} li:only-child>div:first-child:not(:has(img))>div:nth-last-child(2)>p:first-child{font-size:clamp(2.75rem,5.5vw,7rem)}
${on("cart")} li:only-child>div:first-child>div:nth-last-child(2)>p:last-child,${on("order")} li:only-child>div:first-child>span{font-size:clamp(2rem,3vw,3.25rem)}
${place("form", "form")}{grid-column:1;align-self:stretch;background:var(--o-panel)}
${on("form")}>div{min-height:calc(var(--h) + var(--t1-promo,0px))}
${place("form", "order")}{grid-column:2;position:sticky;top:var(--o-top);z-index:0}
${on("order")}>div{position:static;display:flex;flex-direction:column;min-height:calc(var(--h) + var(--t1-promo,0px))}
${on("order")}>div>div:first-child,${on("order")}>div>p,${on("order")}>div>div.divide-dashed>div:last-child{${HIDE}}
${on("order")}>div>div.divide-dashed{flex:1;min-height:0;display:flex;flex-direction:column}
${on("order")} ul{flex:1;min-height:0;padding-bottom:var(--t1-promo,0px);grid-auto-rows:minmax(11rem,1fr)}
${on("order")}>div>div.divide-dashed>div:nth-child(2){position:sticky;bottom:0;flex:none;display:flex;background:var(--o-panel);flex-wrap:wrap;align-items:center;gap:0 clamp(1.5rem,3vw,3.5rem);min-height:var(--bar);padding:.5rem 1.5rem}
${on("order")} .divide-dashed .justify-between{gap:.75rem}
}
@media (min-width:1024px) and (max-width:1199px){
${on("cart", "order")} ul:has(>:nth-child(2)){grid-auto-rows:minmax(42vw,1fr)}
}
@media (min-width:1024px) and (max-height:46rem){
${ROOT}:has([data-code-box]) [data-dressed=cart]>div:first-child>p{${HIDE}}
}
@media (min-width:1280px){
${on("cart", "order")} ul:has(>:nth-child(3):last-child){grid-template-columns:repeat(3,minmax(0,1fr))}
${on("cart", "order")} li:first-child:nth-last-child(3){grid-column:auto}
}
`;

export const TILES_CSS = `${TONES}${PHONE}${COMPUTER}`.replace(/\n/g, "");
