// The boxes look's cart, checkout, thank-you page and tracker. What the
// shopper picked is a pile of boxes on a phone and a wall of them on a
// computer; whatever is asked or answered is printed on the label of one
// tall box beside them, as on the product page.

import { ORDERS_CSS } from "../orders.css";
import { box, card, FRAME, PAPER, wall } from "./cardboard";
import { BoxesStyle } from "./skin";

const ROOT = "[data-store-root]";
const CUT = 'img:is([src*="t1_boxes%2Fp"],[src*="t1_boxes/p"])';
const PRINT = `img:not(${CUT.slice(3)})`;
const on = (...parts: string[]) => `${ROOT} :is(${parts.map((p) => `[data-dressed=${p}]`).join()})`;
const page = (part: string) => `${ROOT}:has(>main>div>.schn-section>[data-dressed=${part}])`;

/** A line of the cart or of the checkout's list, named more closely than any
 *  rule of the shared sheet names it. */
const line = (part: string) => `${on(part)} li:nth-child(n):nth-child(n):nth-child(n)`;
const CART = line("cart");
const ORDER = line("order");
const LISTS = `${on("cart", "order")} ul`;

const IN_ROOM = on("thanks", "track");
const STAGE = `${IN_ROOM}>div>[data-order-stage]`;
/** The stage of an order whose photos the shop shows: they stand on a box,
 *  and the thanks are printed on its label. */
const SHOWN = `${STAGE}:has(>[data-thanks-pieces])`;
/** The stage with the order's parcel on it, under the poster. */
const PARCELLED = "[data-order-stage]:has(>[data-order-parcel])";

/** Kurdish letters carry marks over and under them, which touch in lines as
 *  close as the Arabic ones. */
const KURDISH = `${ROOT} :is([data-dressed=thanks],[data-dressed=track]):is(:lang(ckb),:lang(ku))`;

/** An empty layer behind its element's own words. */
const BEHIND = `content:"";position:absolute;z-index:-1`;
/** A shop's own photo, framed and standing on a lid. */
const FRAMED = `border:.375rem solid var(--bk-surface-alt);border-bottom:0;box-shadow:0 1px 2px rgb(0 0 0/.3),0 0 1.375rem -.375rem rgb(0 0 0/.55)`;
/** How far a piece stands over the edge of the lid under it. */
const OVER_LID = "calc(var(--lid) * -.28)";

/** `--gap` is the room left beside a box, `--in` the card around its label;
 *  `--edge` is where the label starts, `--pad` where its words do. */
const BASE = `
${ROOT}{--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(23rem,31vw,38rem);--o-panel:var(--bk-surface);--o-title:var(--bk-ink);--o-tile-a:transparent;--o-tile-b:transparent;--o-field:color-mix(in srgb,var(--bk-surface) 52%,var(--bk-surface-alt));--o-side:var(--bk-accent);--o-on-side:var(--bk-ink-on-accent)}
${ROOT} [data-dressed]{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--line:1.1;--lid:1.75rem;--in:.5rem;--proud:.3125rem;--gap:.625rem;--edge:calc(var(--gap) + var(--proud) + var(--in));${FRAME}}
${ROOT} [data-dressed] h1{font-weight:800}
${ROOT} [data-dressed]:not([data-dressed=empty]) ${CUT}{object-fit:contain;object-position:50% 100%;mask-image:linear-gradient(to top,transparent,#000 3%)}
`;

/** The room behind a whole page: its light comes in under the header, and it
 *  ends in the page's own colour. */
const ROOM_NARROW =
  "linear-gradient(var(--bk-surface),transparent 7rem,transparent 72vw,var(--bk-surface) 120vw),url(/looks/t1/boxes-room-m.webp) 50% 0/100% auto no-repeat,var(--bk-surface);background-blend-mode:normal,hard-light";
const ROOM_WIDE =
  "background:linear-gradient(var(--bk-surface),transparent 8rem,transparent calc(var(--h) * .8),var(--bk-surface) var(--h)),url(/looks/t1/boxes-room-d.webp) 50% 0/100% var(--h) no-repeat,var(--bk-surface);background-blend-mode:normal,hard-light";

/** The pieces that stand on a box of their own: the photo over the lid, the
 *  words and the quantity on the label. */
const standsOn = (li: string) => `
${li}{display:grid;grid-template:minmax(0,1fr) auto auto/minmax(0,1fr);isolation:isolate}
${li}::before,${li}::after{content:"";position:static;inset:auto;z-index:-1;grid-area:2/1/4/2}
${li}::before{${box()}}
${li}::after{margin:calc(var(--lid) + var(--in)) calc(var(--proud) + var(--in)) var(--in);${PAPER}}
${li}>div:first-child{display:contents}
${li}>div:first-child>div:nth-last-child(3){grid-area:1/1;container-type:size;z-index:1;aspect-ratio:auto;margin:0 3% ${OVER_LID};overflow:visible}
${li}>div:first-child>div:nth-last-child(3) ${PRINT}{inset:auto 0 calc(var(--lid) * .28)!important;width:min(100cqw - 1rem,100cqh - var(--lid) * .28)!important;height:auto!important;margin-inline:auto;aspect-ratio:1;${FRAMED}}
${li}>div:first-child>div:nth-last-child(2){grid-area:2/1;margin:calc(var(--lid) + var(--in)) calc(var(--proud) + var(--in)) var(--in)}
${li}>div:first-child>:last-child{grid-area:2/1;align-self:end;margin:0 calc(var(--proud) + var(--in)) var(--in)}
${li}>div:nth-child(2){grid-area:3/1;margin:calc(var(--in) * -1) calc(var(--proud) + var(--in)) var(--in)}
`;

/** The cart on a phone: one box on another, blue and brown by turns, as in
 *  the tower the shop opens with. A single piece stands on its box. */
const PILE = `
@media (max-width:1023px){
:is(${page("cart")},${page("form")}){--o-panel:transparent}
:is(${page("cart")},${page("form")},${page("empty")})>main{background:${ROOM_NARROW}}
:is(${page("cart")},${page("empty")})>main{display:block}
${on("empty")}{background:none}
}
@media (max-width:639px){
${on("cart")} ul{gap:0;padding:0 var(--gap)}
${CART}{--face:var(--bk-accent);position:relative;isolation:isolate}
${CART}:nth-child(even){--face:var(--bk-primary)}
${CART}:not(:only-child){padding:calc(var(--lid) + var(--in)) calc(var(--in) + var(--proud)) var(--in)}
${CART}:not(:only-child)::before{${BEHIND};inset:0;${box()}}
${CART}:not(:only-child)::after{${BEHIND};inset:calc(var(--lid) + var(--in)) calc(var(--in) + var(--proud)) var(--in);${PAPER}}
${CART}:not(:only-child)>div:first-child>div:nth-last-child(3){aspect-ratio:auto;min-height:8.75rem}
${standsOn(`${CART}:only-child`)}
${CART}:only-child:has(img){grid-template-rows:62vw auto auto}
${CART}:only-child>div:first-child>div:nth-last-child(2){padding:.625rem .75rem .75rem}
${CART}:only-child>div:first-child>div:nth-last-child(2)>p:first-child{font-size:1.25rem}
${CART}:only-child>div:first-child>div:nth-last-child(2)>p:last-child{font-size:1.625rem}
${CART}:only-child>div:first-child>:last-child{flex-direction:row-reverse;align-items:center;justify-self:end;gap:.25rem;padding:.375rem .5rem}
}
@media (max-width:349px){
${CART}:not(:only-child)>div:first-child{grid-template-columns:34% minmax(0,1fr)}
}
`;

/** A computer: one room behind the page, the tall box with the label on the
 *  side one reads from, and what was picked standing on boxes on the other. */
const ROOM = `
@media (min-width:1024px){
${ROOT}{--o-top:4.5rem;--o-bar:5.25rem;--o-under:27.5rem}
${ROOT} [data-dressed]{--lid:clamp(2.25rem,5svh,4rem);--in:.75rem;--gap:1.25rem;--floor:1.5rem}
:is(${page("cart")},${page("form")}){--o-panel:transparent}
:is(${page("cart")},${page("form")})>main{${ROOM_WIDE}}
}
`;

/** The tall box that holds the title, the money, the form or the answers. */
const TALL = `
@media (min-width:1024px){
${on("cart")}>div:first-child,${on("form")}{--face:var(--bk-primary);--proud:.375rem;isolation:isolate}
:is(${on("cart")}>div:first-child,${on("form")})::before{${BEHIND};inset:0 calc(var(--proud) * -1);${box()}}
${on("cart")}>div:first-child{top:calc(var(--o-top) + var(--t1-promo,0px));height:calc(var(--h) - var(--floor));margin:0 var(--gap) var(--floor);padding:calc(var(--lid) + var(--in) + clamp(.25rem,(100svh - 35rem) * .2,1.25rem)) calc(var(--in) + 1.25rem) 0}
${on("cart")}>div:first-child::after{${BEHIND};inset:calc(var(--lid) + var(--in)) var(--in) var(--in);${PAPER}}
${on("sum", "group")}{margin:0 calc(var(--gap) + var(--in)) calc(var(--floor) + var(--in));--pad:1.25rem}
${on("sum")}>div:last-child{padding:0 1.25rem 1.25rem}
${on("form")}{position:relative;--pad:1.25rem;margin:0 var(--gap) var(--floor);padding:calc(var(--lid) + var(--in)) var(--in) var(--in)}
${on("form")}>div{min-height:calc(var(--h) + var(--t1-promo,0px) - var(--floor) - var(--lid) - var(--in) * 2);${PAPER}}
}
`;

/** The label of a box with a piece on it: the name and the price, and what
 *  changes the quantity under them, or beside them where there is room. */
const labelled = (li: string) => `
${li}{--face:var(--bk-accent);padding:1rem clamp(.75rem,1.2vw,1.5rem) 0}
${li}:is(:nth-child(4n+2),:nth-child(4n+3)){--face:var(--bk-primary)}
${li}>div:first-child>div:nth-last-child(2){padding:.875rem 1.125rem 4.25rem}
${li}>div:first-child>div:nth-last-child(2)>p:last-child:not(:first-child){margin-top:auto}
${li}>div:first-child>:last-child{flex-direction:row;align-items:center;justify-content:space-between;padding:.5rem .75rem .75rem}
${li}:only-child{width:min(76%,150svh);margin-inline:auto}
`;
/** What was picked, from a tablet up: every piece stands on its own box, two
 *  or three to a shelf. An uneven count has its large boxes on the first. */
const STAND = `
@media (min-width:640px){
${standsOn(CART)}${labelled(CART)}
${CART}{container:t1-tile/size}
${on("cart")} ul{padding:0 clamp(0rem,calc((100vw - 48rem) * .06),2rem) var(--floor,1rem)!important;grid-auto-rows:minmax(23.5rem,1fr)}
${on("cart")} ul:not(:has(img)){grid-auto-rows:minmax(14rem,1fr)}
${on("cart")} li>div:nth-child(2){padding:0 1.125rem .75rem}
@container t1-tile (min-width:25rem){
${CART}>div:first-child>div:nth-last-child(2){padding-bottom:1.25rem}
${CART}>div:first-child>:last-child{justify-self:end;flex-direction:row-reverse;gap:.5rem}
}
}
@media (min-width:1024px){
${standsOn(ORDER)}${labelled(ORDER)}
${on("order")} ul{padding:0 clamp(.75rem,1.6vw,2rem) var(--floor)!important;grid-auto-rows:minmax(23.5rem,1fr)}
${on("order")} ul:not(:has(img)){grid-auto-rows:minmax(14rem,1fr)}
${ORDER}>div:first-child>div:nth-last-child(2){gap:.375rem;padding-bottom:1rem}
${ORDER}>div:first-child>span:last-child{justify-self:end;padding-inline-end:1.125rem}
@container t1-tile (max-width:24.99rem){
${ORDER}>div:first-child>div:nth-last-child(2){padding-bottom:3.25rem}
${ORDER}>div:first-child>span:last-child{justify-self:start;padding-inline-start:1.125rem}
}
${on("order")}>div>div.divide-dashed>div:nth-child(2){bottom:1rem;width:fit-content;min-height:0;margin:0 clamp(1.5rem,2.8vw,3.5rem) calc(1rem + var(--t1-promo,0px));padding:.75rem 1.25rem;${PAPER}}
${on("order")}:has(li:nth-child(3))>div>div.divide-dashed>div:nth-child(2){position:static}
}
@media (min-width:1536px){
${LISTS}:has(>:nth-child(5)){grid-template-columns:repeat(6,minmax(0,1fr))}
${LISTS}:has(>:nth-child(5))>:nth-child(n){grid-column:span 2}
${LISTS}:has(>:nth-child(5))>:is(:first-child:nth-last-child(3n+2),:first-child:nth-last-child(3n+2)+*,:first-child:nth-last-child(3n+1),:first-child:nth-last-child(3n+1)~:nth-child(-n+4)){grid-column:span 3}
}
`;

/** The checkout on a phone: the pieces stand on the lid of the box whose
 *  label is the order form. */
const FORM_BOX = `
@media (max-width:1023px){
${on("form", "order")}{--pad:calc(var(--edge) + .75rem);--out:.75rem}
${on("order")}>div{align-items:flex-end;gap:.75rem;min-height:0;padding:.5rem var(--gap) 0}
${on("order")}>div>div.divide-dashed{align-items:flex-end;gap:.75rem;min-width:0}
${on("order")} ul{flex:1;min-width:0;overflow:visible;z-index:1;margin-bottom:${OVER_LID}}
${on("order")} li{flex:1 1 0;min-width:0;max-width:11rem}
${on("order")} li+li{margin-inline-start:-1rem}
${on("order")} li>div:first-child>div:nth-last-child(3){width:100%;height:6rem;background:none;overflow:visible}
${on("order")} li>div:first-child>div:nth-last-child(3) ${PRINT}{inset:auto 0 calc(var(--lid) * .28)!important;width:min(100%,5.75rem)!important;height:auto!important;aspect-ratio:1;${FRAMED}}
${on("order")}>div>div.divide-dashed>div{flex:none;min-width:0;padding-bottom:.625rem}
${on("order")} .divide-dashed .justify-between{flex-direction:column;align-items:flex-start;gap:0;padding:0}
${on("order")} .divide-dashed .justify-between>span{font-size:.875rem;line-height:1.5}
${on("order")} .divide-dashed .justify-between>span:last-child{font-size:1.0625rem}
${on("form")}{position:relative;isolation:isolate;--face:var(--bk-primary);padding-top:calc(var(--lid) + var(--in))}
${on("form")}::before{${BEHIND};inset:0 var(--gap);${box()}}
${on("form")}::after{${BEHIND};inset:calc(var(--lid) + var(--in)) var(--edge) calc(var(--bar) + var(--in));${PAPER}}
${on("form")} [data-delivery-chips]{margin-inline:-.75rem;padding-inline:.75rem;scroll-padding-inline:.75rem}
}
`;

/** An empty cart: its words on the tall box, and a few of the shop's pieces
 *  on boxes of their own, on the shelves of the home page. A shop with none
 *  to show prints its words on a box that stands open, with only paper in it. */
const FEW = `${on("empty")} [data-empty-pieces]`;
const BESIDE_FEW = `${on("empty")}>div:has(>[data-empty-pieces])`;
const ALONE = `${on("empty")}>div:not(:has(>[data-empty-pieces]))`;
const NONE = `
${FEW}{--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);--plank:.625rem}
${ALONE}{--w:min(100vw - var(--gap) * 2,110svh);--sunk:.09;position:relative;isolation:isolate;justify-content:flex-end;${wall("m", "50% 100%")}}
${ALONE}::before{content:"";flex:none;width:calc(var(--w) * .98);aspect-ratio:900/435;margin:0 auto calc(var(--w) * var(--sunk) * -1);background:url(/looks/t1/tissue.webp) 0 0/100% 100%}
${ALONE}>h1{--face:var(--bk-accent);position:relative;isolation:isolate;flex:none;width:var(--w);margin:0 auto 1.5rem;padding:1.625rem 1.5rem 1.375rem;text-align:center}
${ALONE}>h1::before{${BEHIND};inset:0;${card("front")};border-radius:0 0 3px 3px;box-shadow:inset 0 2px 0 rgb(255 255 255/.35)}
${ALONE}>h1::after{${BEHIND};inset:1rem .75rem .75rem;${PAPER}}
${ALONE}>h1 .fit{--fit-max:calc((var(--h) - var(--bar) - var(--w) * (.48 - var(--sunk)) - 5.5rem) / var(--stack) / var(--line))}
@media (min-width:1024px){
${ALONE}{--sunk:.2;${wall("d", "50% 100%")}}
${BESIDE_FEW}{--tall:calc(var(--h) - 13.5rem);--o-panel:transparent;--pad:calc(var(--gap) + var(--in) + 1.25rem);position:relative;isolation:isolate;${ROOM_WIDE}}
${BESIDE_FEW}::before,${BESIDE_FEW}::after{content:"";z-index:-1;grid-area:1/1;align-self:start;position:sticky;top:calc(var(--o-top) + var(--t1-promo,0px))}
${BESIDE_FEW}::before{--face:var(--bk-primary);--proud:.375rem;height:calc(var(--h) - var(--floor));margin:0 calc(var(--gap) - var(--proud)) var(--floor);${box()}}
${BESIDE_FEW}::after{top:calc(var(--o-top) + var(--t1-promo,0px) + var(--lid) + var(--in));height:calc(var(--h) - var(--floor) - var(--lid) - var(--in) * 2);margin:calc(var(--lid) + var(--in)) calc(var(--gap) + var(--in)) calc(var(--floor) + var(--in));${PAPER}}
${BESIDE_FEW}>h1{padding-top:calc(var(--lid) + var(--in) + 1.25rem)}
${BESIDE_FEW}>.bg-bk-primary{bottom:calc(var(--floor) + var(--in));width:auto;margin:0 calc(var(--gap) + var(--in)) calc(var(--floor) + var(--in));padding-inline-start:1.25rem}
${FEW} .t1b-card{padding-inline:max(.75rem,4.5%,(100% - var(--tall) * 1.02) / 2)}
}
`;

/** The room of the thank-you page and the tracker. Under it, or beside it on
 *  a computer, everything the shop says is on the label of one more box. */
const ANSWERS = `
${IN_ROOM}{--line:.92;--pad:calc(var(--edge) + .75rem);--free:clamp(19rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 15.75rem,42rem)}
${on("track")}:has(form){--free:clamp(13rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 16.5rem - var(--more,0px),36rem)}
${KURDISH}{--line:1.08}
${STAGE}{z-index:-3;${wall("m", "50% 70%")}}
${IN_ROOM}>div{position:relative;isolation:isolate}
${IN_ROOM}>div::before,${IN_ROOM}>div::after{content:"";position:absolute;grid-area:2/1/-1/-1}
${IN_ROOM}>div::before{--face:var(--bk-primary);z-index:-2;inset:0 var(--gap);${box()}}
${IN_ROOM}>div::after{z-index:-1;inset:calc(var(--lid) + var(--in)) var(--edge) calc(var(--bar) + var(--in));${PAPER}}
${IN_ROOM}>div>${PARCELLED}>h1 .fit:last-child>span>span{margin-bottom:.14em}
${on("thanks")}>div>${PARCELLED}>h1{padding-top:calc(var(--free) * .12)}
${STAGE}+*{padding-top:calc(var(--lid) + var(--in) + .875rem)}
${STAGE}+[data-track-orders]{margin-top:calc(var(--lid) + var(--in));padding-top:0}
${STAGE}+a[data-self-confirm=done]{margin-top:calc(var(--lid) + var(--in) + .75rem);padding-top:.75rem}
${IN_ROOM}>div>[data-track-orders]{margin-inline:var(--edge)}
${on("track")} form>p{padding-top:calc(var(--lid) + var(--in) + .875rem)}
${SHOWN}>h1{--face:var(--bk-accent);--line:1.4;--own:calc(var(--edge) - var(--gap));position:relative;isolation:isolate;order:1;flex:none;width:auto;margin:0 var(--gap);text-align:center;padding:calc(var(--lid) + var(--in) + .625rem) calc(var(--own) + .75rem) calc(var(--in) + .25rem)}
${SHOWN}>h1::before{${BEHIND};inset:0;${box()}}
${SHOWN}>h1::after{${BEHIND};inset:calc(var(--lid) + var(--in)) var(--own) var(--in);${PAPER}}
${SHOWN}>h1 .fit.fit{--fit-max:calc(var(--free) * .36 / var(--stack))}
${SHOWN}>h1 .fit.fit>span>span{margin-block:0}
${SHOWN}>[data-thanks-pieces]{--w:min(150cqh,100cqw);--least:0%!important;display:flex;align-items:flex-end;justify-content:center;z-index:1;margin:0 var(--gap) ${OVER_LID}}
${SHOWN}>[data-thanks-pieces="2"]{--w:54cqw}
${SHOWN}>[data-thanks-pieces="3"]{--w:41cqw}
${SHOWN}>[data-thanks-pieces="4"]{--w:34cqw}
${SHOWN}>[data-thanks-pieces]>span{width:var(--w);height:100cqh;overflow:visible}
${SHOWN}>[data-thanks-pieces]>span+span{margin-inline-start:min(0px,(100cqw - var(--w) * var(--n)) / (var(--n) - 1))}
${SHOWN}>[data-thanks-pieces]>span:has(${PRINT}){width:min(100cqh - var(--lid) * .28,100cqw / var(--n))!important;margin-inline:0!important}
${SHOWN}>[data-thanks-pieces] ${PRINT}{inset:auto 0 calc(var(--lid) * .28)!important;width:calc(100% - .75rem)!important;height:auto!important;margin-inline:auto;aspect-ratio:1;${FRAMED}}
@media (min-width:1024px){
${IN_ROOM}{--edge:calc(var(--gap) + var(--in));--pad:calc(var(--edge) + 1.25rem);--free:calc(100svh - var(--o-top) - var(--t1-promo,0px))}
${on("track")}:has(form){--free:calc(100svh - var(--o-top) - var(--t1-promo,0px))}
${IN_ROOM}>div{grid-template-columns:calc(var(--o-panel-w) - var(--side) - var(--edge)) calc(var(--side) + var(--edge)) minmax(0,1fr)}
${IN_ROOM}>div::before,${IN_ROOM}>div::after{grid-area:1/1/-1/3}
${IN_ROOM}>div::before{--proud:.375rem;inset:var(--over) calc(var(--gap) - var(--proud)) var(--floor)}
${IN_ROOM}>div::after{inset:calc(var(--over) + var(--lid) + var(--in)) var(--edge) calc(var(--floor) + var(--in))}
${STAGE}{overflow:visible;background:none}
${STAGE}::before{content:"";position:absolute;z-index:-1;inset-block:0;inset-inline:calc(var(--o-panel-w) * -1) 0;${wall("d", "50% 100%")}}
${STAGE}+*{padding-top:calc(var(--over) + var(--lid) + var(--in) + 1.25rem)}
${STAGE}+[data-track-orders]{margin-top:calc(var(--over) + var(--lid) + var(--in))}
${STAGE}+a[data-self-confirm=done]{margin-top:calc(var(--over) + var(--lid) + var(--in) + 1.25rem)}
${on("track")} form>p{padding-top:calc(var(--over) + var(--lid) + var(--in) + 1.25rem)}
${on("track")} form>label+:is(label,button){margin-bottom:1.25rem}
${IN_ROOM} .bg-bk-primary{padding-inline-start:1.25rem}
${on("thanks")} [data-self-confirm=open]>:is(button,[role=alert]),${on("track")} [data-track-bar]{width:auto;margin-inline:var(--edge)}
${on("track")} [data-track-bar]{margin-bottom:calc(var(--floor) + var(--in))}
${on("thanks")}>div>div:last-child>:is(.bg-bk-primary,[data-soft-whatsapp]){margin-bottom:calc(var(--floor) + var(--in))}
${on("thanks")}>div>div:last-child>.bg-bk-primary{margin-inline:var(--edge)}
${on("thanks")}>div>div:last-child>[data-soft-whatsapp]{margin-inline-end:var(--edge)}
${on("thanks")}>div>div:last-child>[data-soft-whatsapp]+.bg-bk-primary{margin-inline-end:0}
${SHOWN}>h1{--box:clamp(10rem,30svh,24rem);align-self:center;width:min(76%,150svh);margin:0 0 calc(var(--floor) + var(--t1-promo,0px));padding-inline:calc(var(--own) + 1.5rem)}
${SHOWN}>h1 .fit.fit{--fit-max:calc(var(--box) / var(--stack) / var(--line))}
${SHOWN}>[data-thanks-pieces]{align-self:center;width:min(76%,150svh)}
${on("thanks")}>div>${PARCELLED}>h1 :not([data-hangs])>.fit{--fit-max:calc(var(--free) * .4 / var(--stack))}
}
@media (prefers-reduced-motion:no-preference){
${SHOWN}>[data-thanks-pieces]>span{transform-origin:50% 100%;animation:t1b-arrive .8s backwards}
}
@keyframes t1b-arrive{0%{transform:translateY(-115cqh);animation-timing-function:cubic-bezier(.4,0,.9,.7)}48%{transform:none;animation-timing-function:ease-out}60%{transform:scale(1.025,.95);animation-timing-function:ease-in-out}78%{transform:translateY(-1.6%) scale(.995,1.01);animation-timing-function:ease-in-out}to{transform:none}}
`;

const CSS = `${ORDERS_CSS}${BASE}${PILE}${ROOM}${TALL}${STAND}${FORM_BOX}${NONE}${ANSWERS}`.replace(/\n/g, "");

export function BoxesOrders({ cards }: { cards?: boolean }) {
  return (
    <>
      {cards && <BoxesStyle />}
      <style href="bk-t1_boxes-orders" precedence="bk-sections">
        {CSS}
      </style>
    </>
  );
}
