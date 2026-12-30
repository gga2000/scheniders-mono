// The sport look's cart, order form, thank-you page and tracker, on the same
// pitch and before the same wall as the shop. What was picked is the shopper's
// line-up: each piece lies on its own mown stripe, seen from above. Where
// there is money to read or a form to fill the page is quiet: ink on the
// page's own ground.

import { ORDERS_CSS } from "../orders.css";
import { TILES_CSS, UPRIGHT } from "../tiles.css";
import { cardParcel } from "../parcel.css";
import { BALL, CUT as OUR_PHOTO, FINE, flat, GRAIN, LYING as LONG_ONES, MOWN, MOWN_IN_THE_DARK, rim, SHADE, shade, TILE, TURNS } from "./pitch";
import { CIRCLE, FIELD } from "./shelf.css";
import { TrackStyle } from "./skin";
import { THANKS_GOAL } from "./thanks.css";
import { TRACKER } from "./tracker.css";
import { lead, snug } from "../title-face";

const ROOT = "[data-store-root]";
const DARK = `${ROOT}[data-bk-scheme=dark]`;
const CUT = `img${OUR_PHOTO}`;
const LYING = `img${LONG_ONES}`;
/** A photo a shop took itself: a board with a white rim. */
const OWN = `img:not(${OUR_PHOTO})`;
const on = (...names: string[]) => `${ROOT} :is(${names.map((p) => `[data-dressed=${p}]`).join()})`;

const LINES = on("cart", "order");
const LINE = `${LINES} li>div:first-child`;
const PHOTO = `${LINE}>div:nth-last-child(3)`;
const WORDS = `${LINE}>div:nth-last-child(2)`;
const PRICE = `${on("cart")} li>div:first-child>div:nth-last-child(2)>p:last-child`;
const GO = `${on("cart", "sum", "empty", "form", "thanks", "track")} .bg-bk-primary`;
const FEW = `${on("empty")} [data-empty-pieces]`;

const PLASTER = `${TILE} 30% 60%/${GRAIN}`;
const PAINT = flat("var(--bk-chalk)");

/** `--paint` is how wide a line on the pitch is; the shared pages keep the
 *  name `--line` for a title's line height. */
const BASE = `
${ROOT}{${SHADE};${MOWN};--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(22.5rem,31vw,42rem);--o-panel:transparent;--o-fade:var(--bk-surface);--o-title:var(--bk-ink);--o-tile-a:var(--stripe);--o-tile-b:var(--lane);--o-field:var(--bk-surface-alt);--o-step:color-mix(in srgb,var(--bk-chalk) 30%,transparent);--o-in:1rem;--o-side:color-mix(in srgb,var(--bk-primary) 86%,var(--bk-on-primary));--o-on-side:var(--bk-on-primary);--tape:var(--bk-primary)}
${DARK}{${MOWN_IN_THE_DARK};--o-title:var(--bk-primary-display);--tape:var(--bk-surface)}
${ROOT} [data-dressed]{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-r:0;--line:${lead(1.05)};--paint:.55rem}
@media (min-width:1024px){
${ROOT}{--o-top:4.5rem;--o-bar:5.25rem;--o-in:1.5rem .75rem}
${ROOT} [data-dressed]{--paint:.8rem}
}
${GO}{--o-say:${snug("1.375rem", "1.0625rem")}}
${GO}>span>span:first-child>:first-child{font-family:var(--bk-font-display);font-weight:900;word-spacing:.12em}
${GO} small,${LINES} li small{font:700 .55em/1 var(--bk-font-body),sans-serif}
`;

/** A piece on its stripe: ours turned a little and over the stripe's upper
 *  edge, where a header does not cover it, a shop's own photo as a board. Its
 *  shadow stays on its own stripe, because each line of a cart is painted over
 *  the one before it. A turned shoe reaches past its column, so the last one is
 *  cut at the screen's edge. */
const LYING_THERE = `
${LINES} ul{overflow-x:clip}
${PHOTO}{container-type:size;overflow:visible}
${PHOTO}:has(${CUT}){filter:drop-shadow(.5rem .6rem .05rem ${shade(36)})}
${PHOTO} ${CUT}{--turn:5deg;inset:-5% 5% auto!important;width:90%!important;height:98%!important;object-fit:contain;rotate:var(--turn)}
${LINES} li:nth-child(even) ${CUT}{--turn:-6deg}
${LINES} li:nth-child(n) ${LYING}{--turn:-18deg}
${PHOTO} ${OWN}{--b:min(88cqh,106cqw);inset:0!important;margin:auto;width:calc(var(--b)*.8)!important;height:var(--b)!important;${rim(".36rem")};box-shadow:0 0 0 1px ${shade(12)},.5rem .6rem .05rem ${shade(36)};rotate:2.5deg}
${LINES} li:nth-child(even) ${OWN}{rotate:-3deg}
${WORDS}>p:first-child{font-family:var(--bk-font-display);font-weight:800;line-height:1.3}
${PRICE}{font-weight:900}
`;

const PHONE = `
@media (max-width:639px){
${on("cart")} ul{padding-block:var(--paint);background:${PLASTER},${PAINT};background-blend-mode:hard-light}
${on("cart")} li{background:${PLASTER},${flat("var(--tile)")};background-blend-mode:hard-light}
${PHOTO}{aspect-ratio:1/1.04}
${WORDS}>p:first-child{font-size:1.25rem}
${PRICE}{font-size:min(1.625rem,7vw)}
}
`;

/** From a tablet on the stripes are as wide as a column and painted on the
 *  list itself, so a last row that is not full is only more ground: on a
 *  computer five pieces and more simply follow each other, three in a row
 *  where there is room. A piece has its stripe to itself wherever that is
 *  higher than wide. */
const MANY = `${LINES} ul:has(>:nth-child(5))`;
const WIDE = `
@media (min-width:640px){
${on("cart")} ul{--columns:2;padding-block:var(--paint);background:${PLASTER},${PAINT} 0 0/100% var(--paint) no-repeat,${PAINT} 0 100%/100% var(--paint) no-repeat,repeating-linear-gradient(90deg,var(--stripe) 0 calc(100%/var(--columns)),var(--lane) 0 calc(200%/var(--columns)));background-blend-mode:hard-light,normal,normal,normal}
${on("cart")} li:nth-child(n){background:none}
}
@media (min-width:1024px){
${LINES} li:nth-child(n){background:none}
${PHOTO} ${CUT}{top:3%!important;height:92%!important}
${on("cart")}:is(:lang(ckb),:lang(ku))>div:first-child{gap:1rem}
${LINE}:not(:has(img))>div:nth-last-child(2)>p:first-child{-webkit-line-clamp:5;font-size:clamp(1.75rem,2.7vw,3.75rem);line-height:${lead(1.2)}}
${on("cart")} ul{padding-block:0;padding-inline-start:var(--paint);background:${PLASTER},repeating-linear-gradient(90deg,var(--stripe) 0 calc(100%/var(--columns)),var(--lane) 0 calc(200%/var(--columns))) content-box,${PAINT};background-blend-mode:hard-light,normal,normal}
}
@media (min-width:1024px){${MANY}>:first-child{grid-column:auto}}
@media (min-width:1280px){
${LINES} ul:has(>:nth-child(3):last-child){--columns:3}
${MANY}{--columns:3;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(19rem,1fr)}
${on("order")} ul:has(>:nth-child(5)){grid-auto-rows:minmax(15rem,1fr)}
}
@container t1-tile (min-width:41rem) and (max-aspect-ratio:1){
${UPRIGHT(LINE)}
${WORDS}{padding-block:1rem 1.375rem}
${LINE}>:last-child{padding:.75rem 1rem 1rem}
}
`;

/** A tablet's screen is often lower than it is wide: a photo takes what the
 *  name and the price leave of it. The first of an odd number has the whole
 *  width, and larger words. */
const FIRST = `${on("cart")} li:first-child:nth-last-child(odd)>div:first-child`;
const TABLET = `
@media (min-width:640px) and (max-width:1023px){
${on("cart")} li>div:first-child>div:nth-last-child(3){aspect-ratio:auto;height:max(14rem,min(50vw,100svh - var(--t1-promo,0px) - 21rem))}
${FIRST}>div:nth-last-child(3){height:max(18rem,min(62vw,100svh - var(--t1-promo,0px) - 15.5rem))}
${FIRST}>div:nth-last-child(2)>p:first-child{font-size:1.875rem}
${FIRST}>div:nth-last-child(2)>p:last-child{font-size:2.25rem}
${FEW} .t1k-patch{max-height:max(14rem,100svh - var(--t1-promo,0px) - 22rem)}
}
`;

/** One piece alone stands in the centre circle. */
const alone = (part: string) => `${on(part)} li:only-child>div:first-child>div:nth-last-child(3)`;
const inTheMiddle = (part: string) => `
${on(part)} ul:has(>:only-child){--columns:1}
${alone(part)}{--line:var(--paint);isolation:isolate}
${alone(part)}::before{${CIRCLE}}
`;
const ALONE = `
${inTheMiddle("cart")}
@media (max-width:639px){
${alone("cart")}{aspect-ratio:auto;height:max(11rem,min(100vw,100svh - var(--t1-promo,0px) - 22.5rem))}
}
@media (min-width:1024px){${inTheMiddle("order")}}
`;

/** What the shopper picked, beside the form: on a phone it lies on one stripe
 *  under the header, on a computer on the pitch as in the cart, with the sums
 *  on the ground in front of it. */
const PICKED_PHOTO = `${on("order")} li>div:first-child>div:nth-last-child(3)`;
const PICKED = `
@media (max-width:1023px){
${on("order")}{background:${PLASTER},${PAINT} 0 100%/100% var(--paint) no-repeat,${flat("var(--stripe)")};background-blend-mode:hard-light,normal,normal}
${on("order")}>div{padding-bottom:var(--paint);padding-inline-start:calc(var(--pad) - .5rem)}
${on("order")} li:nth-child(n),${PICKED_PHOTO}:nth-child(n){background:none}
${PICKED_PHOTO} ${CUT}{top:9%!important;height:82%!important}
}
@media (max-width:1023px) and (max-height:42rem){
${PICKED_PHOTO}:nth-child(n){min-height:5.25rem}
}
@media (min-width:1024px){
${on("order")}>div{padding-inline-start:var(--paint);background:${PLASTER},${flat("var(--bk-surface)")} content-box,${PAINT};background-blend-mode:hard-light,normal,normal}
${on("order")} ul{--columns:2;background:${PLASTER},repeating-linear-gradient(90deg,var(--stripe) 0 calc(100%/var(--columns)),var(--lane) 0 calc(200%/var(--columns)));background-blend-mode:hard-light,normal}
${on("order")}>div>div.divide-dashed>div:nth-child(2){min-height:calc(var(--bar) + var(--paint));padding-top:calc(var(--paint) + .5rem);background:${PLASTER},${PAINT} 0 0/100% var(--paint) no-repeat,${flat("var(--bk-surface)")};background-blend-mode:hard-light,normal,normal}
}
`;

/** What is asked: every field is a box painted on the pitch, as the sizes are
 *  on the product page. White lines from edge to edge between them, and the
 *  one being written in is white. */
const BOX = `${on("form", "track")} form>:is(label.block,[data-track-add],[data-testid=referral-field],[data-checkout-delivery-when],div:has(>label.block),div:has(>div>input[type=number]))`;
const CHIPS = `${on("form")} [data-delivery-chips]`;
const FORM = `
${on("form", "track")}{--rule:.3rem;--in:calc(var(--pad) - .75rem);--o-chip:color-mix(in srgb,var(--bk-chalk) 34%,transparent)}
${BOX}{margin:var(--rule) var(--bleed,calc(var(--pad)*-1)) var(--below,0)!important;padding-inline:var(--in);background:${TILE} 30% 60%/${FINE} var(--o-field);background-blend-mode:hard-light;box-shadow:0 0 0 var(--rule) var(--bk-chalk)}
${BOX} label.block{background:none}
${BOX}:focus-within,${BOX} label.block:focus-within{outline:none}
${BOX}:has(:is(input,textarea):focus){background:var(--bk-cloth);color:var(--bk-words-on-cloth)}
${on("form", "track")} form :is(input,textarea):focus::placeholder{color:color-mix(in srgb,currentColor 85%,transparent)}
${BOX}:has([aria-invalid=true]){box-shadow:0 0 0 var(--rule) var(--bk-chalk),inset 0 -.25rem 0 var(--bk-danger)}
${on("form")} [data-checkout-delivery-when]>span:first-child:nth-child(1){margin:0;padding:.5rem .75rem .375rem;font-size:.875rem;font-weight:500}
${CHIPS}{margin-inline:calc(var(--in)*-1);padding:0 var(--pad) .75rem;scroll-padding-inline:var(--pad)}
${CHIPS}>button:nth-child(n){background:var(--o-chip);color:inherit}
${CHIPS}>[aria-pressed=true]:nth-child(n){background:var(--bk-primary);color:var(--bk-on-primary)}
${on("form")} form>:is([role=alert],p[role=status]:not([data-sorry-credit]),p:not([class*=flex])):nth-child(n){grid-row:-3/-2;align-self:end;box-shadow:0 calc(var(--rule)*-1) 0 var(--bk-chalk)}
`;

/** Beside an empty cart: the shop's own cards, on the pitch as on its shelves.
 *  Whatever room the page has left goes to the pieces. One alone, or the last
 *  of an odd number, has the whole width and the centre circle. */
const LAST = `${FEW}>:last-child:nth-child(odd)`;
const ONLY = `${FEW}>:only-child`;
const inCircle = (card: string) => `
${card} .t1k-patch::before{${CIRCLE}}
${card} .t1k-patch:not([data-cut])>.t1k-laid{inset:0;margin:auto;width:64cqmin;height:auto;aspect-ratio:4/5}
`;
/** On a wide card what adds the piece stands beside its price, not at the far
 *  end of the line. */
const BESIDE_PRICE = "grid-template-columns:auto auto minmax(0,1fr);column-gap:1.5rem";
const four = (part: string) => `${FEW}[data-empty-pieces="4"] ${part}`;
const EMPTY = `
${FEW}{--line:var(--paint);--columns:2;${FIELD}}
${FEW} .t1k-patch{flex:1 0 auto}
${FEW} .t1k-card-words{flex:none}
@media (max-width:1023px){
${inCircle(LAST)}
${LAST} .t1k-patch{aspect-ratio:1}
${LAST}{--price:2rem;--room:(100vw - 5.75rem)}
${LAST} .t1k-card-name{font-size:1.625rem}
}
@media (min-width:640px) and (max-width:1023px){
${LAST} .t1k-patch{aspect-ratio:2}
${LAST} .t1k-card-words{${BESIDE_PRICE}}
}
@media (min-width:1024px){
${FEW}{--room:(34vw - 8rem);grid-auto-rows:minmax(0,1fr);min-height:var(--h);padding-block:0;padding-inline-start:var(--paint);background:${PLASTER},repeating-linear-gradient(90deg,var(--stripe) 0 calc(100%/var(--columns)),var(--lane) 0 calc(200%/var(--columns))) content-box,${PAINT};background-blend-mode:hard-light,normal,normal}
${FEW} .t1k-patch{flex:1 1 0;min-height:0;aspect-ratio:auto}
${FEW} .t1k-patch:not([data-cut])>.t1k-laid{inset:0;margin:auto;width:min(87cqw,70cqh);height:auto;aspect-ratio:4/5}
${FEW}[data-empty-pieces="3"]{--columns:3;--room:(23vw - 6.5rem);grid-template-columns:repeat(3,minmax(0,1fr))}
${FEW}[data-empty-pieces="3"]>:last-child{grid-column:auto}
${inCircle(ONLY)}
${ONLY}{--price:clamp(1.75rem,2.7vw,3.5rem)}
${ONLY} .t1k-card-name{font-size:clamp(1.5rem,2.5vw,3.25rem);line-height:${lead(1.25)}}
${ONLY} .t1k-card-words{${BESIDE_PRICE}}
}
@media (min-width:1024px) and (max-width:1279px){
${four("[data-cut]>.t1k-laid")}{inset:7% 6% 3%}
${four(".t1k-patch[data-lying]")}{--turn:-10deg}
${four(":nth-child(odd)>.t1k-patch[data-lying]")}{--turn:9deg}
}
@media (min-width:1280px){
${FEW}[data-empty-pieces="4"]{--room:(18vw - 5.5rem)}
${FEW}[data-empty-pieces="4"]>*{flex-direction:row}
${four(".t1k-patch")}{flex:none;width:47%}
${four(".t1k-card-words")}{flex:1;padding-block:1.5rem 1.25rem;padding-inline-start:.5rem}
}
`;

/** An order on its way: the ball rolls along the button at the edge of its
 *  filling, quick at first and then ever slower, and the words stand where it
 *  has passed (`helpers/order-press.tsx` draws the rest). */
const SENDING = `${ROOT}:not([data-bk-motion=reduce]) [data-dressed=form] [data-order-press=sending]`;
const ROLLING = "14s cubic-bezier(.03,.62,.1,1) .12s both";
/** The words up to where the ball is, counted from the button's edge. */
const passed = (way: string) =>
  `inset(-1rem calc((1 + var(--way))/2*(100% + var(--pad) - ${way})) -1rem calc((1 - var(--way))/2*(100% + var(--pad) - ${way})))`;
const KICKED = `
${TURNS}
${on("form")}{--way:1}
${on("form")}:is(:lang(ar),:lang(ckb),:lang(ku)){--way:-1}
${on("form")} .bg-bk-primary{container-type:inline-size}
@media (prefers-reduced-motion:no-preference){
${SENDING}~.bk-press-fill{animation:bk-press-fill ${ROLLING}}
${SENDING}>.bk-press-line:not(.bk-press-left){animation:t1k-said ${ROLLING}}
${SENDING}+[data-order-press]>svg{visibility:hidden}
${SENDING}+[data-order-press]::after{--ball:2.75rem;content:"";position:absolute;z-index:1;inset-block:0;inset-inline-start:calc(var(--ball)/-2);width:var(--ball);height:var(--ball);margin-block:auto;border-radius:50%;${BALL};animation:t1k-sent ${ROLLING}}
}
@keyframes t1k-sent{from{--t1k-frame:0}to{--t1k-frame:calc(var(--way)*27);transform:translateX(calc(var(--way)*94cqw))}}
@keyframes t1k-said{from{clip-path:${passed("0px")}}to{clip-path:${passed("94cqw")}}}
`;

/** The parcel is white card like the lines and the ball, shut with the shop's
 *  own tape. A dark shop's main colour is a pale one: there the tape is as dark
 *  as the wall. */
const CARTON = cardParcel(`${on("thanks", "track")}>div>[data-order-stage]>[data-order-parcel]`, {
  light: "#fdfbf7",
  dark: "#51463f",
  tape: "linear-gradient(100deg,color-mix(in srgb,var(--tape) 78%,#fff),var(--tape) 46%)",
  flat: "var(--tape)",
  deep: "#000",
});

const CSS = `${ORDERS_CSS}${TILES_CSS}${BASE}${LYING_THERE}${PHONE}${WIDE}${TABLET}${ALONE}${PICKED}${FORM}${KICKED}${CARTON}${THANKS_GOAL}${TRACKER}${EMPTY}`.replace(/\n/g, "");

export function TrackOrders({ cards }: { cards?: boolean }) {
  return (
    <>
      {cards && <TrackStyle />}
      <style href="bk-t1_track-orders" precedence="bk-sections">
        {CSS}
      </style>
    </>
  );
}
