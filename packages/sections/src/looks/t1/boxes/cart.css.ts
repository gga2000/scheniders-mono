// The boxes look's cart. On a phone what was picked is a tower of shoe boxes:
// the page's title on the lid of the first, its shoes on top, and under them
// all the largest box, with the money on its label. On a computer the boxes
// stand side by side on one long box, which keeps the title, the money and the
// button at the foot of the screen.

import { holds, on, page, place, ROOT } from "../order-parts";
import { CUT_AT_TWO, digit } from "../title-face";
import { card, PAPER, ROOM_NARROW, ROOM_WIDE } from "./cardboard";
import { boxUnder, CUT, ON_FRONT, onLid, PRINT, PRINTED, SHOES } from "./order-box";

const CART = on("cart");
const SUM = on("sum");
const GROUP = on("group");
const FOOT = on("sum", "group");
const HEAD = `${CART}>div:first-child`;

/** The parts of the lines that `which` names, or of every line. */
const line = (which = "") => `${CART} li${which}>div:first-child`;
const photo = (which = "") => `${line(which)}>div:nth-last-child(3)`;
const words = (which = "") => `${line(which)}>div:nth-last-child(2)`;

/** One box: its label says what is in it, the size as large as on a real one. */
const BOX = `
${CART} li{--face:var(--bk-accent);position:relative;isolation:isolate;padding:${ON_FRONT}}
${CART} li:nth-last-child(even){--face:var(--bk-primary)}
${boxUnder(`${CART} li`)}
${line()}{display:grid;grid-template:repeat(3,auto) minmax(.5rem,1fr) auto/auto minmax(0,1fr) auto;align-items:start}
${words()},${line()} [data-cart-variant]{display:contents}
${line()} [data-variant-sep]{display:none}
${words()}>p:first-child{grid-area:1/2;margin:0;padding:.625rem .75rem 0;font-size:1.125rem;text-wrap:pretty;${CUT_AT_TWO}}
${line()} [data-variant-rest]{grid-area:2/2;padding:.125rem .75rem 0;color:var(--bk-ink);font-size:1rem;line-height:1.5}
${line()} [data-cart-box]{grid-area:3/2;padding:0 .75rem;color:var(--bk-ink);font-size:.9375rem;line-height:1.5}
${line()} [data-variant-size]{grid-area:1/3/5/4;align-self:stretch;display:grid;place-items:center;width:var(--mark);min-height:6rem;background:var(--bk-ink);color:var(--bk-surface-alt);font-family:var(--bk-font-display);font-size:min(var(--mark) * .66,var(--mark) * .86 / (var(--chars) * ${digit(0.6)}));font-weight:800;line-height:1;direction:ltr}
${words()}>p:last-child{grid-area:5/1/6/3;align-self:center;margin:0;padding-inline:.75rem;font-size:min(1.5rem,5.6vw);line-height:1.3}
${line()}>:last-child{grid-area:5/2/6/4;justify-self:end;flex-direction:row;align-items:center;gap:.125rem;padding:.375rem}
${CART} li>div:nth-child(2){padding:0 .375rem .375rem}
${photo()}{grid-area:1/1/5/2;align-self:end;width:6.5rem;height:6rem;margin-inline-start:.5rem;overflow:visible}
${photo(":not(:has(img))")}{display:none}
${photo()} ${PRINT}{inset:.5rem 0 0!important;height:calc(100% - .5rem)!important;object-fit:cover}
`;

/** The shoes of a box that nothing stands on. */
const onTop = (which: string) => `
${photo(which)}{position:absolute;inset:auto 0 calc(100% - 1px);width:auto;height:calc(var(--stand) + var(--rise,0rem));margin:0}
${photo(which)} ${CUT}{${SHOES}}
${photo(which)} ${PRINT}{${PRINTED}}
`;

const TOWER = `
@media (max-width:1023px){
${page("cart")}>main{display:block;margin-top:-3.5rem;padding-top:3.5rem;${ROOM_NARROW}}
${CART}{--stand:.75rem;--deep:4rem;--rise:2rem;--say:var(--bk-on-primary);display:grid;grid-template:var(--stand) auto/var(--tower);justify-content:center}
${CART}:has(li:first-child img){--stand:min(var(--tower) * .62,40svh)}
${CART}:has(li:first-child:nth-last-child(odd)){--say:var(--bk-ink-on-accent)}
${CART}>ul{grid-area:2/1}
${HEAD}{grid-area:2/1;z-index:1;align-self:start;flex-direction:row;align-items:center;justify-content:space-between;gap:1rem;height:var(--deep);margin:0;padding:0 1.125rem}
${HEAD}>p{color:var(--say);font-size:1.0625rem;font-weight:600;white-space:nowrap}
${onLid(`${CART} h1`, "2.25rem", "var(--tower) - 14.5rem")}
${CART} li:first-child{--lid:var(--deep)}
${CART} li:nth-child(3n+2){translate:3px}
${CART} li:nth-child(3n+3){translate:-2px}
${onTop(":first-child")}
${words(":first-child")}>p:first-child{font-size:1.25rem}
${FOOT}{--face:var(--bk-primary);--pad:.875rem;position:relative;width:calc(var(--tower) + .5rem);margin:0 auto 1.5rem;padding:${ON_FRONT}}
${boxUnder(FOOT, 0)}
${FOOT}::before{box-shadow:0 1rem 1.25rem -.75rem rgb(0 0 0/.5)}
:is(${SUM}>[data-receipt-soft],${SUM}>[data-together],${GROUP}>*){position:relative;z-index:1}
}
`;

/** The page's rows on a computer: the boxes, and under them the long box in
 *  two parts, the lid that belongs to the lines and the front that belongs to
 *  the money. Both keep the foot of the screen while a long cart scrolls. */
const at = (n: number) => `${ROOT}>main:has(>div:nth-child(${n})>.schn-section>[data-dressed=cart])`;
const ROWS = [1, 2, 3, 4]
  .map(
    (n) => `
${at(n)}{grid-template:${n > 1 ? `repeat(${n - 1},auto) ` : ""}minmax(auto,1fr) var(--deep) var(--low)/minmax(0,1fr)}
${at(n)}>div:is(${holds("cart")}){grid-row:${n}/span 2}
${at(n)}>div:is(${holds("sum")},${holds("group")}){grid-row:${n}/span 3}`,
  )
  .join("");

/** The list with exactly `n` lines. */
const lines = (n: number) => `${CART}>ul:has(>:last-child:nth-child(${n}))`;
/** The shoes stand on this box and on all that come after it. */
const topFrom = (box: string) => onTop(`:is(${box},${box}~li)`);
/** With `n` boxes to a row, and the rows built from below: the first box of
 *  the upper one. */
const upper = (n: number) => `:nth-child(${n}n+1):nth-last-child(-n+${n})`;

const SHELF = `
@media (min-width:1024px){
${page("cart")}{--deep:clamp(3.5rem,12svh - 2.25rem,6rem);--low:clamp(8.25rem,17svh,9.5rem);--gap:clamp(1rem,1.6vw,2rem);--side-by:2.5vw}
${page("cart")}>main{min-height:calc(var(--h) + 4.5rem);align-items:stretch;margin-top:-4.5rem;padding-top:4.5rem;${ROOM_WIDE}}
${ROWS}
:is(${place("cart", "cart")},${place("cart", "cart")}>.schn-section,${CART}){display:grid;grid-template:subgrid/minmax(0,1fr)}
:is(${place("cart", "cart")}>.schn-section,${CART}){grid-row:1/-1}
${CART}{--lid:clamp(2.25rem,5svh,2.75rem);--in:.75rem}
${CART}>ul{--c:3;--rows:1;--label:10.125rem;--gift:0rem;--tall:calc(var(--lid) + var(--label) + var(--gift));--stand:clamp(6.5rem,var(--h) - var(--deep) - var(--low) - var(--tall) * var(--rows) - 1rem,30rem);grid-area:1/1;align-self:end;display:flex;flex-wrap:wrap-reverse;justify-content:center;gap:0 var(--gap);padding:var(--stand) calc(var(--side-by) + var(--gap)) 0}
${CART}>ul:has([data-cart-wrap]){--gift:3.5625rem}
${CART} li{flex:none;width:calc((100% - var(--gap) * (var(--c) - 1)) / var(--c));min-height:var(--tall);container-type:inline-size}
${CART}>ul:has(>:nth-child(4)){--rows:2;--lid:clamp(1.75rem,12svh - 4rem,2.75rem)}
${line()} [data-variant-size]{min-height:5.25rem}
${photo()}{height:5.25rem}
${line()}>:last-child{padding-block:.25rem}
${lines(1)}{--c:1}
${lines(2)}{--c:2}
${CART} li:only-child{max-width:46rem}
${HEAD}{--face:var(--bk-primary);--say:var(--bk-on-primary);grid-area:1/1/3/2;align-self:end;position:sticky;bottom:var(--low);z-index:1;flex-direction:row;align-items:center;justify-content:space-between;gap:2rem;height:var(--deep);margin:0 calc(var(--side-by) - var(--proud));padding:0 2rem;${card("lid")};border-radius:3px}
${HEAD}>p{color:var(--say);font-size:1.25rem;font-weight:600}
${onLid(`${CART} h1`, "calc(var(--deep) * .58)", "60vw")}
:is(${place("cart", "sum")},${place("cart", "group")}){align-self:end;position:sticky;bottom:0;z-index:2}
${FOOT}{--face:var(--bk-primary);--in:.875rem;height:var(--low);margin:0 var(--side-by);padding:var(--in);isolation:isolate;position:relative;background:linear-gradient(rgb(0 0 0/.42),transparent) 0 0/100% 1.5rem no-repeat,url(/looks/t1/box-board.webp) 0 0/25rem,var(--face);background-blend-mode:normal,hard-light}
${FOOT}::after{content:"";position:absolute;z-index:-1;inset:var(--in);${PAPER}}
${SUM}{display:grid;grid-template:repeat(2,minmax(0,1fr))/minmax(min-content,.8fr) minmax(0,1.2fr) minmax(20.5rem,1.1fr);align-items:center}
${SUM}>[data-receipt-soft]{display:contents}
${SUM}>[data-receipt-soft]>div:not([data-code-box]){grid-area:1/1/3/2;padding-inline:1.25rem 1.5rem}
${SUM}>[data-receipt-soft]>div:not([data-code-box]):has(>:nth-child(4)){columns:2;column-gap:2rem}
${SUM} .justify-between{break-inside:avoid;gap:1rem;white-space:nowrap}
${SUM} [data-code-box]{grid-area:1/2;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:0 1rem;padding:0 1.5rem}
${SUM} [data-code-box]>div:first-child{flex-direction:column;align-items:flex-start;gap:0}
${SUM} [data-code-box]>*{margin:0}
${SUM}>[data-together]{grid-area:2/2;padding:0 1.5rem}
${SUM}>[data-together] label+p:not([role=alert]){display:none}
${SUM}>[data-together] form:has(label){display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 .5rem;margin:.375rem 0 0}
${SUM}>[data-together] form>[role=alert]{grid-column:1/-1;text-align:start}
${SUM}>[data-together] div:has(>form label) p:not([role=alert]){display:none}
${SUM}:not(:has(>[data-together])) [data-code-box],${SUM}:not(:has([data-code-box]))>[data-together]{grid-row:1/3}
${SUM}:has(>[data-together] label):has([data-code-box]){grid-template-rows:minmax(0,2fr) minmax(0,3fr)}
${page("cart")}:has([data-together] label):has([data-code-box]){--low:12.5rem}
${SUM}>div:last-child{grid-area:1/3/3/4;align-self:stretch}
${GROUP}>[data-group-part]{height:100%;padding:0}
${GROUP}>[data-group-part]>div{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(23rem,.5fr);align-items:center;height:100%}
${GROUP}>[data-group-part]>div>div:first-child{align-items:center;padding-inline:1.25rem}
${GROUP}>[data-group-part] a{grid-area:1/3;height:100%;margin:0;padding-inline:1.5rem;font-size:1.375rem}
${GROUP}>[data-group-part] button{grid-area:1/2;margin:0;padding:0 1.5rem}
${topFrom(":first-child:nth-last-child(-n+3)")}
@container (max-width:20rem){
${words()}>p:last-child{grid-area:4/1/5/3;align-self:end;padding-top:.5rem}
${line()}>:last-child{grid-area:5/1/6/4;justify-self:stretch;justify-content:space-between;padding-inline:.375rem .5rem}
}
}
@media (min-width:1024px) and (max-width:1199px){
${CART}>ul:has(>:nth-child(4)){--c:2}
${lines(3)}{--label:13rem}
${topFrom(upper(2))}
}
@media (min-width:1200px){
${lines(4)}{--c:4;--rows:1;--label:13rem}
${topFrom(":first-child:nth-last-child(4)")}
${topFrom(upper(3))}
}
`;

export const CART_CSS = `${BOX}${TOWER}${SHELF}`;
