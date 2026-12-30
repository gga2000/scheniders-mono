// The Lapis look's cart is the jeweller's receipt: a long slip of paper that
// lies on the velvet, and beside every line of it, over the paper's edge, the
// piece itself. On a phone the slip lies on the side one reads from and the
// pieces down the other. On a computer it lies in the middle, the pieces take
// turns at its two sides, and the money keeps the foot of the screen.

import { holds, on, oneLine, page, place, READS_RTL, ROOT } from "../order-parts";
import { laid } from "./order-jewels";
import { ON_PAPER, onSheet, SHEET } from "./paper";
import { SLIP } from "./table";
import { GOLD } from "./velvet";

const PAGE = page("cart");
const MAIN = `${PAGE}>main`;
const CART = on("cart");
const LINES = `${CART}>ul`;
const SUM = on("sum");
const FOOT = on("sum", "group");
const HEAD = `${CART}>div:first-child`;
const LINE = `${CART} li>div:first-child`;
const WORDS = `${LINE}>div:nth-last-child(2)`;
const CONTROLS = `${LINE}>:last-child`;
/** The piece that belongs to the lines `which` names. */
const jewel = (which = "") => `${CART} li${which}>div:first-child>div:nth-last-child(3)`;
const JEWEL = jewel();
/** The list with exactly `n` lines, and the page with one. */
const lines = (n: number) => `${LINES}:has(>:last-child:nth-child(${n}))`;
const ALONE = `${PAGE}:has([data-dressed=cart]>ul>:only-child)`;

/** The page's rows: the lines, and under them the money. The paper is drawn
 *  over both, so nothing has to know how long it is. */
const at = (n: number) => `${ROOT}>main:has(>div:nth-child(${n})>.schn-section>[data-dressed=cart])`;
const ROWS = [1, 2, 3, 4]
  .map(
    (n) => `
${at(n)}{grid-template-rows:${n > 1 ? `repeat(${n - 1},auto) ` : ""}var(--lines) auto}
${at(n)}::before{grid-row:${n}/span 2}
${at(n)}>div:is(${holds("cart")}){grid-row:${n}}
${at(n)}>div:is(${holds("sum")},${holds("group")}){grid-row:${n + 1}}`,
  )
  .join("");

/** What is printed on the paper. The size of a ring is a ring. `--edge` is the
 *  paper's margin on the side one reads from, `--end` the other one. A piece
 *  lies `--lap` over the paper's edge, never as far as its words, and has
 *  `--beside` for itself next to it. The money's own ground leaves the edges
 *  to the pieces. */
const PRINTED = `
${PAGE}{--o-panel:transparent}
${MAIN}{display:grid;overflow-x:clip}
${MAIN}::before{content:"";grid-column:2;z-index:-1;${SHEET}}
${MAIN}>div{grid-column:1/-1;min-width:0}
${MAIN}>div:is(${holds("cart")},${holds("sum")},${holds("group")}){grid-column:2;content-visibility:visible}
${ROWS}
:is(${place("cart", "cart")},${place("cart", "cart")}>.schn-section){display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr)}
${CART}{display:grid;grid-template:auto minmax(0,1fr)/minmax(0,1fr)}
:is(${CART},${FOOT}){${ON_PAPER};--pad:var(--edge);--o-step:var(--o-field)}
${HEAD}{display:flex;flex-flow:row wrap;align-items:baseline;align-content:start;justify-content:space-between;gap:0 .75rem;margin:0;padding:1.25rem var(--pad) 0}
${HEAD}>p{color:inherit;font-size:var(--small);font-weight:500;white-space:nowrap}
${CART} li{position:relative;justify-content:center;padding-block:.5rem;padding-inline:var(--pad) var(--end)}
${LINE}{flex:none;grid-template-columns:auto minmax(0,1fr) auto;align-items:start}
${WORDS},${LINE} [data-cart-variant]{display:contents}
${LINE} [data-variant-sep]{display:none}
${WORDS}>p:first-child{grid-area:1/2;margin-bottom:0;padding-bottom:0;font-size:var(--name);line-height:1.5;text-wrap:pretty}
${WORDS}>p:last-child{color:inherit;font-size:var(--cost);font-weight:700}
${LINE} [data-variant-rest]{grid-area:2/2/3/4;font-size:.9375rem;line-height:1.6}
${LINE} [data-cart-box]{grid-area:3/2/4/4}
${LINE}:has([data-variant-size]) :is(p:first-child,[data-variant-rest],[data-cart-box]){padding-inline-start:.75rem}
${LINE} [data-variant-size]{grid-area:1/1/3/2;display:grid;place-items:center;min-width:2.625rem;height:2.625rem;padding:.25rem;border-radius:2rem;background:linear-gradient(var(--paper) 0 0) content-box,${GOLD};box-shadow:0 1px 1px color-mix(in srgb,var(--print) 40%,transparent);font-size:1rem;font-weight:700;line-height:1;direction:ltr}
${LINE}:not(:has([data-variant-rest])) :is([data-variant-size],p){align-self:center}
${LINE}:not(:has([data-variant-rest])) [data-variant-size]{grid-row:1}
${CONTROLS}{grid-area:5/1/6/4;display:flex;flex-direction:row;align-items:center;gap:.5rem;margin-top:.375rem}
${laid(JEWEL)}
${JEWEL}{--w:min((var(--beside) + var(--lap) - .75rem) / (1 - var(--bare)),var(--jewel));position:absolute;z-index:1;top:calc(50% - var(--w) / 2);inset-inline-start:calc(100% - var(--lap) - var(--w) * var(--bare));width:var(--w);height:var(--w);pointer-events:none}
${jewel(":not(:has(img))")}{display:none}
${CART} li>div:nth-child(2){padding:.25rem 0 0}
${CART} li>div>[data-cart-wrap]{padding-inline:0;background:none}
${FOOT}{--in:calc(100% - var(--pad) * 2);position:relative;background:linear-gradient(var(--print) 0 0) 50% 0/var(--in) 2px no-repeat,linear-gradient(var(--paper) 0 0) 50%/var(--in) 100% no-repeat}
${SUM}>[data-receipt-soft]{padding:1rem var(--pad) .5rem}
${SUM} .justify-between{flex-wrap:wrap;gap:0 .75rem}
${SUM} .justify-between>span:nth-child(n){font-size:var(--small)}
${SUM} .justify-between>span:last-child{margin-inline-start:auto;white-space:nowrap}
${SUM}>[data-together]{padding:.5rem var(--pad) 1.25rem}
${onSheet("group")}
`;

const PHONE = `
@media (max-width:1023px){
${PAGE}{--lines:minmax(auto,1fr);--gap:.625rem;--slip:clamp(13rem,62vw,24rem);--beside:calc(100vw - var(--slip) - var(--gap));--lap:1.25rem;--jewel:11rem;--edge:.875rem;--end:1.75rem;--name:1.0625rem;--cost:min(1.375rem,6vw);--small:.9375rem}
${MAIN}{grid-template-columns:var(--gap) var(--slip) minmax(0,1fr);min-height:calc(100svh - var(--t1-promo,0px) - var(--o-top) - var(--o-bar));padding:.5rem 0 1rem}
${PAGE}:has([data-dressed=cart]${READS_RTL})>main{grid-template-columns:minmax(0,1fr) var(--slip) var(--gap)}
${oneLine(`${CART} h1`, "2.25rem", "var(--slip) - 2rem")}
${LINES}{grid-auto-rows:minmax(10.5rem,1fr);padding-bottom:1.25rem}
:is(${lines(1)},${lines(2)}){--jewel:14rem}
${WORDS}>p:last-child{grid-area:4/1/5/4}
${on("group")} [data-group-part]>div>div:first-child{flex-direction:column;gap:.5rem}
${CART} li:only-child{justify-content:flex-start;min-height:22rem}
${jewel(":only-child")}{--jewel:min(78vw,100% - 9.5rem);top:auto;bottom:0;inset-inline:auto calc((var(--beside) - .75rem) * -1);width:auto;height:var(--jewel);aspect-ratio:1}
}
@media (min-width:640px) and (max-width:1023px){
${PAGE}{--slip:min(30rem,58vw);--gap:1.25rem;--lap:2rem;--jewel:14rem;--edge:1.5rem;--end:2.5rem}
${LINES}{grid-auto-rows:minmax(13rem,1fr)}
${CART} li:only-child{min-height:27rem}
${jewel(":only-child")}{--jewel:100%}
}
`;

/** Few lines share the height of the screen, and their pieces grow with them:
 *  each stands `--shift` lower than the one before, down to beside the money. */
const COMPUTER = `
@media (min-width:1024px){
${PAGE}{--lines:auto;${SLIP};--fall:.875rem;--end:var(--edge);--name:clamp(1.125rem,1.32vw,1.625rem);--cost:clamp(1.25rem,1.53vw,1.875rem);--small:clamp(1rem,1.1vw,1.25rem);--head:clamp(4.75rem,5.6vw,6.5rem)}
${MAIN}{grid-template-columns:minmax(0,1fr) var(--slip) minmax(0,1fr);align-items:stretch;align-content:center;min-height:var(--h);padding:.5rem 0 1.5rem}
${oneLine(`${CART} h1`, "clamp(2.5rem,3.05vw,3.75rem)", "var(--slip) - 14rem")}
${HEAD}{height:var(--head)}
${onSheet("sum")}
${LINES}{--n:4;--shift:0px;--row:8rem;--jewel:calc(var(--row) * 1.96);grid-auto-rows:minmax(var(--row),auto);align-content:start}
${lines(4)}{--shift:1.5svh}
${lines(3)}{--n:3;--shift:3.6svh}
${lines(2)}{--n:2;--shift:7svh}
${lines(1)}{--n:1;--shift:6.75rem}
:is(${[1, 2, 3, 4].map(lines).join()}){--row:clamp(6.75rem,(var(--h) - 24.5rem - var(--code,0rem)) / var(--n),16rem);--jewel:calc((var(--row) + var(--shift)) * 2)}
${[2, 3, 4].map((i) => `${CART} li:nth-child(${i}){--i:${i}}`).join("")}
${lines(3)}>:nth-child(2){--jewel:calc((var(--row) + var(--shift)) * 2.75)}
${lines(1)}{--jewel:min(var(--h) - 3rem,42rem)}
${WORDS}>p:first-child{padding-inline-end:1rem}
${WORDS}>p:last-child{grid-area:1/3}
${JEWEL}{top:max(50% - var(--w) / 2 + var(--shift) * var(--i,1),var(--head) * -1)}
${jewel(":nth-child(odd):not(:only-child)")}{inset-inline:auto calc(100% - var(--lap) - var(--w) * var(--bare))}
${PAGE}:has([data-dressed=sum] [data-code-box]){--code:6.5rem}
${ALONE}{--beside:calc((100vw - var(--slip)) * .74)}
${ALONE}>main{grid-template-columns:minmax(0,.35fr) var(--slip) minmax(0,1fr)}
:is(${place("cart", "sum")},${place("cart", "group")}){position:sticky;bottom:0;z-index:2}
}
`;

export const CART_CSS = `${PRINTED}${PHONE}${COMPUTER}`;
