// The boxes look's cart, checkout, thank-you page and tracker. What the
// shopper picked is a pile of boxes on a phone and a wall of them on a
// computer; whatever is asked or answered is printed on the label of one
// tall box beside them, as on the product page.

import { ORDERS_CSS } from "../orders.css";
import { CART_CSS } from "./cart.css";
import { FORM_CSS } from "./form.css";
import { box, card, FRAME, OPEN, OPEN_TALL, PAPER, ROOM_NARROW, ROOM_WIDE, wall } from "./cardboard";
import { BoxesStyle } from "./skin";
import { lead } from "../title-face";

const ROOT = "[data-store-root]";
const CUT = 'img:is([src*="t1_boxes%2Fp"],[src*="t1_boxes/p"])';
const PRINT = `img:not(${CUT.slice(3)})`;
const on = (...parts: string[]) => `${ROOT} :is(${parts.map((p) => `[data-dressed=${p}]`).join()})`;
const page = (part: string) => `${ROOT}:has(>main>div>.schn-section>[data-dressed=${part}])`;

const IN_ROOM = on("thanks", "track");
const STAGE = `${IN_ROOM}>div>[data-order-stage]`;
/** The stage of an order whose photos the shop shows: they stand on a box,
 *  and the thanks are printed on its label. */
const SHOWN = `${STAGE}:has(>[data-thanks-pieces])`;
/** The stage with the order's parcel on it, under the poster. */
const PARCELLED = "[data-order-stage]:has(>[data-order-parcel])";

/** Kurdish letters carry marks over and under them, which touch in lines as
 *  close as the Arabic ones. Its "track your order" is twice as long: on a
 *  small laptop the words take the place of the arrow. */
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
${ROOT}{--tower:min(100vw - 1rem,36rem);--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(23rem,31vw,38rem);--o-panel:var(--bk-surface);--o-title:var(--bk-ink);--o-tile-a:transparent;--o-tile-b:transparent;--o-field:color-mix(in srgb,var(--bk-surface) 52%,var(--bk-surface-alt));--o-side:var(--bk-accent);--o-on-side:var(--bk-ink-on-accent)}
${ROOT} [data-dressed]{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--line:${lead(1.1)};--mark:5.25rem;--lid:1.75rem;--in:.75rem;--proud:.3125rem;--gap:.625rem;--edge:calc(var(--gap) + var(--proud) + var(--in));${FRAME}}
${ROOT} [data-dressed] h1{font-weight:800}
${page("cart")}{--o-panel:transparent}
${ROOT} [data-dressed]:not([data-dressed=empty]) ${CUT}{object-fit:contain;object-position:50% 100%;mask-image:linear-gradient(to top,transparent,#000 3%)}
`;

const PILE = `
@media (max-width:1023px){
${page("empty")}>main{margin-top:-3.5rem;padding-top:3.5rem;${ROOM_NARROW}}
${page("empty")}>main{display:block}
${on("empty")}{background:none}
}
`;

/** A computer: the light falls into the page's room, and the tall box with the
 *  label stands on the side one reads from. */
const ROOM = `
@media (min-width:1024px){
${ROOT}{--o-top:4.5rem;--o-bar:5.25rem;--o-under:27.5rem}
${ROOT} [data-dressed]{--lid:clamp(2.25rem,5svh,4rem);--in:.75rem;--gap:1.25rem;--floor:1.5rem}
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
${ALONE}{--w:min(100vw - var(--gap) * 2,110svh);--mouth:${OPEN_TALL};position:relative;isolation:isolate;justify-content:flex-end;margin-top:-3.5rem;padding-top:3.5rem;${wall("m", "50% 100%")}}
${ALONE}::before{--face:var(--bk-accent);content:"";flex:none;width:var(--w);height:calc(var(--w) * var(--mouth));margin:0 auto;${OPEN}}
${ALONE}>h1{--face:var(--bk-accent);position:relative;isolation:isolate;flex:none;width:var(--w);margin:0 auto 1.5rem;padding:1.625rem 1.5rem 1.375rem;text-align:center}
${ALONE}>h1::before{${BEHIND};inset:0;${card("front")};border-radius:0 0 3px 3px;box-shadow:inset 0 2px 0 rgb(255 255 255/.35)}
${ALONE}>h1::after{${BEHIND};inset:1rem .75rem .75rem;${PAPER}}
${ALONE}>h1 .fit{--fit-max:calc((var(--h) - var(--bar) - var(--w) * var(--mouth) - 5.5rem) / (var(--stack) * var(--line) + .22))}
${ALONE}>h1 .fit:first-child>span>span{padding-top:.2em}
@media (min-width:1024px){
${ALONE}{--mouth:.3;margin-top:-4.5rem;padding-top:4.5rem;${wall("d", "50% 100%")}}
${BESIDE_FEW}{--tall:calc(var(--h) - 13.5rem);--o-panel:transparent;--pad:calc(var(--gap) + var(--in) + 1.25rem);position:relative;isolation:isolate;margin-top:-4.5rem;padding-top:4.5rem;${ROOM_WIDE}}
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
${IN_ROOM}{--line:${lead(0.92)};--pad:calc(var(--edge) + .75rem);--free:clamp(19rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 15.75rem,42rem)}
${on("track")}:has(form){--free:clamp(13rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 16.5rem - var(--more,0px),36rem)}
${KURDISH}{--line:${lead(1.08)}}
@media (min-width:1024px) and (max-width:1365px){${KURDISH} a.bg-bk-primary>span>[aria-hidden]{display:none}}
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
${on("thanks")}{--o-fade:var(--bk-surface-alt)}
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

const CSS = `${ORDERS_CSS}${BASE}${ROOM}${CART_CSS}${FORM_CSS}${PILE}${NONE}${ANSWERS}`.replace(/\n/g, "");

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
