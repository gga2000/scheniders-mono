// The outfit look's cart and order form. What was picked is worn: the outfit
// stands before the sunlit wall, as in the look's opening. Whatever is written
// or asked is on burgundy cloth, under the outfit on a phone and beside it on
// a computer, and the cloth is never longer than its words. The thank-you page
// and the tracker: answers.css.

import { HIDE, holds, on, page, place, ROOT } from "../order-parts";
import { ORDERS_CSS } from "../orders.css";
import { lead } from "../title-face";
import { ANSWERS_CSS } from "./answers.css";
import { CLOTH, ON_CLOTH, PATCH, PINKED } from "./cloth";
import { ON_TOMATO, TOMATO, TOMATO_WORDS } from "./colours";
import { GROUNDS, OutfitStyle, room } from "./skin";
import { FIGURE, PRINTS, TALL, WORN_CSS } from "./worn.css";

const CART = on("cart");
const SUM = on("sum");
const GROUP = on("group");
const ORDER = on("order");
const FORM = on("form");
const EMPTY = on("empty");

/** One of our example photos: `p5` to `p8` hang from the hips, `p9` to `p12`
 *  stand on the floor. */
const ours = (...n: number[]) => `:is(${n.map((x) => `[src*="t1_outfit%2Fp${x}."],[src*="t1_outfit/p${x}."]`).join()})`;
const CUT = `img:is([src*="t1_outfit%2Fp"],[src*="t1_outfit/p"])`;

/** The pages that open with the wall: it begins behind the header, which is
 *  clear until the page scrolls. `--up` is how far it reaches up there. */
const opening = (...parts: string[]) => `${ROOT}:has(>main>div:first-of-type :is(${parts.map((p) => `[data-dressed=${p}]`).join()}))`;
const OPENS = opening("cart", "form", "order", "empty");
/** Where \`main\` is a box it moves up under the header itself; where it only
 *  holds the page's parts (\`display:contents\`), its first part does. */
const RISES = "margin-top:calc(var(--up) * -1)";

/** One outfit alone leaves room for the title beside it. */
const ALONE = `:has(>${TALL})`;

const BASE = `${GROUNDS}
${ROOT}{--up:0px;--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(24rem,34vw,38rem);--o-panel:transparent;--o-title:${TOMATO_WORDS};--t1o-ink:var(--bk-ink);--t1o-danger:var(--bk-danger);--o-field:color-mix(in srgb,var(--bk-secondary) 84%,var(--bk-words-on-secondary));--o-step:var(--o-field);--o-side:var(--o-field);--o-on-side:var(--bk-words-on-secondary);--o-fade:var(--bk-secondary)}
${ROOT} [data-dressed]{--t1-go:${TOMATO};--t1-on-go:${ON_TOMATO};--line:${lead(1.2)}}
@media (min-width:1024px){${ROOT}{--o-top:4.5rem;--o-bar:5.25rem}}
@supports (animation-timeline:scroll()){
${OPENS}{--up:var(--o-top)}
${OPENS}>main,${opening("empty")}>main>div:first-of-type{${RISES}}
@media (max-width:1023px){${opening("cart")}>main>div:first-of-type{${RISES}}}
${OPENS} .t1-head::before{animation:t1-solid linear both;animation-timeline:scroll(root);animation-range:0 3rem}
}
${CART}>ul,${SUM},${GROUP},${ORDER}>div>div.divide-dashed{${CLOTH};${ON_CLOTH}}
${FORM}{${ON_CLOTH}}
`;

/** What was picked, line by line: a swatch cut from the piece, its name and
 *  its price, and under them its size and how many. */
const PICKED = `
${CART}>ul{align-content:start;padding:.25rem var(--pad) 0}
${CART} li{padding-block:.875rem .375rem}
${CART} li+li{box-shadow:inset 0 1px 0 var(--bk-divider)}
${CART} li>div:first-child{grid-template-columns:auto minmax(0,1fr);column-gap:.875rem}
${CART} li>div:first-child:not(:has(img)){grid-template-columns:minmax(0,1fr)}
${CART} li>div:first-child:not(:has(img))>div:nth-last-child(3){display:none}
${CART} li>div:first-child>div:nth-last-child(3){--z:1.5;align-self:start;width:var(--swatch,4.5rem);height:var(--swatch,4.5rem);clip-path:${PINKED};background:var(--t1o-patch)}
${CART} li>div:first-child>div:nth-last-child(3) ${CUT}{transform:scale(var(--z));transform-origin:50% 42%}
${CART} li ${CUT}${ours(5, 6, 7, 8)}{--z:2;transform-origin:50% 8%}
${CART} li ${CUT}${ours(9, 10, 11, 12)}{--z:1.35;transform-origin:50% 74%}
${CART} li>div:first-child>div:nth-last-child(2){grid-area:1/-2;display:grid;grid-template:auto minmax(2.75rem,auto)/minmax(0,1fr) auto;align-content:start;align-items:center;column-gap:.875rem}
${CART} li>div:first-child>div:nth-last-child(2)>p:not(:first-child,:last-child){grid-column:1/-1;max-width:calc(100% - 11rem)}
${CART} li>div:first-child>div:nth-last-child(2)>p:last-child{grid-area:1/2;align-self:start;font-size:1.25rem;line-height:1.3}
${CART} li>div:first-child>:last-child{grid-area:1/-2;place-self:end;flex-direction:row;align-items:center;gap:.25rem}
${CART} [data-cart-wrap]{padding-inline:.75rem}
${CART} li>div:nth-child(2){padding:.25rem 0 .75rem;padding-inline-start:calc(var(--swatch,4.5rem) + .875rem)}
${SUM}>[data-receipt-soft]{box-shadow:inset 0 1px 0 var(--bk-divider)}
`;

/** Where the shopper writes: patches in the colour of the words. */
const WRITTEN = `
${on("form", "track")} form :is(label.block,[data-testid=referral-field]),${FORM} form>div:has(>label.block),${FORM} form>div:has(>div>input[type=number]),${SUM} [data-code-box] div:has(>input),${SUM}>[data-together] label{${PATCH}}
`;

/** The form's title, in two lines: its words are ours, and none of them is
 *  longer than eight letters in any language (orders.test). */
const TWO_LINES = `
${FORM} h1 .fit{display:block;white-space:normal;container-type:normal;line-height:1.12}
${FORM} h1 .fit::after{content:none}
${FORM} h1 .fit span{display:inline;inline-size:auto;font-size:inherit;container-type:normal}
`;
const lettersIn = (width: string) => `${width} / (8 * .52 * var(--bk-display-wide,1.15))`;

const PHONE = `
@media (max-width:1023px){
${CART}{--scene:clamp(16rem,(100svh - var(--t1-promo,0px)) * .5,30rem);display:grid;grid-template:var(--up) repeat(3,auto)/minmax(0,1fr);isolation:isolate}
${CART}::before{content:"";grid-area:1/1/4/2;z-index:-1;${room("m", "50% 100%")}}
${CART}>div:first-child{grid-area:2/1;flex-flow:row wrap;align-items:baseline;justify-content:space-between;gap:0 1rem;margin:0;padding:0 var(--pad) .5rem}
${CART}>div:first-child>p{font-size:1.0625rem;font-weight:600;white-space:nowrap;color:inherit}
${CART}>[data-worn]{grid-area:3/1;height:var(--scene)}
${CART}>${FIGURE}{height:min(var(--scene),100vw * var(--high) / (var(--n) * .78 + .02));margin-bottom:.875rem}
${CART}>${PRINTS}{height:min(var(--scene) * .84,100vw)}
${CART}>ul{grid-area:4/1}
${CART}${ALONE}>div:first-child{grid-area:3/1;z-index:1;align-self:start;justify-self:start;display:block;width:44%;padding:.5rem var(--pad) 0;padding-inline-end:0}
${CART}${ALONE}>[data-worn]{height:var(--scene);margin-inline-start:38%}
${CART}:not(${ALONE}) h1{width:auto;font-size:3.25rem;line-height:1.35}
${CART}:not(${ALONE}) h1 :is(.fit,.fit>span,.fit>span>span){display:inline;width:auto;inline-size:auto;font-size:inherit;container-type:normal}
${CART}:not(${ALONE}) h1 .fit{font-size:min(1em,(100vw - 2rem)/(var(--longest,8)*.52*var(--bk-display-wide,1.15)))}
${CART}:not(${ALONE}) h1 .fit::after{content:none}
${page("form")}>main{position:relative;isolation:isolate;min-height:calc(100svh - var(--t1-promo,0px) - var(--o-top) + var(--up))}
${ORDER}>div{--scene:clamp(10rem,27svh,18rem);display:grid;grid-template:calc(var(--up) + var(--scene)) auto/minmax(0,1fr);isolation:isolate}
${ORDER}>div::before{content:"";grid-area:1/1;z-index:-1;${room("m", "50% 100%")}}
${ORDER}>div>div:first-child,${ORDER}>div>p,${ORDER} ul,${ORDER}>div>div.divide-dashed>div:last-child{${HIDE}}
${ORDER}>div>[data-worn]{grid-area:1/1;margin-top:var(--up);margin-inline-start:46%}
${ORDER}>div>${FIGURE}{margin-bottom:.625rem}
${ORDER}>div>${TALL}:has([data-place="0"]):has([data-place="1"]){margin-bottom:0;overflow-y:clip}
${ORDER}>div>${TALL}:has([data-place="0"]):has([data-place="1"])>div{--W:min(100cqh / .84,100cqw / .8);inset:.25rem 0 auto}
${ORDER}>div>div.divide-dashed{grid-area:2/1;padding:1rem var(--pad) .375rem}
${ORDER}>div>div.divide-dashed>div:nth-child(2){display:grid;grid-template-columns:repeat(auto-fit,minmax(7rem,1fr));gap:.5rem 1rem}
${ORDER}>div>div.divide-dashed>div:nth-child(2):has(>[data-delivery-note]){grid-template-columns:repeat(2,auto);justify-content:space-between}
${ORDER}>div>div.divide-dashed>div:nth-child(2)>[data-delivery-note]{grid-column:2;margin-top:-.5rem;padding:0}
${ORDER} .divide-dashed .justify-between{flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:0;padding:0}
${ORDER} .divide-dashed .justify-between>span{font-size:.875rem;line-height:1.5}
${ORDER} .divide-dashed .justify-between>span:last-child{font-size:min(1.125rem,4.4vw);white-space:normal}
${place("form", "form")}{content-visibility:visible}
${place("form", "form")}>.schn-section{position:static!important;opacity:1!important;transform:none!important;will-change:auto!important;transition:none!important}
${FORM}{${CLOTH}}
${FORM} [data-checkout-style=soft]>div:first-child{position:absolute;z-index:2;top:calc(var(--up) + .75rem);inset-inline-start:0;width:50%;margin:0!important;padding-inline-start:var(--pad)}
${FORM} h1 .fit{font-size:min(3.5rem,${lettersIn("(50vw - var(--pad))")})}
}
@media (min-width:640px) and (max-width:1023px){
${on("cart", "sum")}{--pad:max(1rem,calc(50vw - 19rem))}
${SUM}>[data-receipt-soft]{padding-inline:var(--pad)}
}
`;

/** On a computer the cloth hangs in the corner one reads from, as high as what
 *  is written on it: the title over it on the wall, the outfit beside it. The
 *  rows of the cart and of its sums are the page's own, so the outfit can
 *  stand beside both. */
const cartAt = (n: number) => `${ROOT}>main:has(>div:nth-child(${n})>.schn-section>[data-dressed=cart])`;
const formAt = (n: number) => `${ROOT}>main:has(>div:nth-child(${n})>.schn-section>[data-dressed=form])`;
const before = (n: number) => (n > 1 ? `repeat(${n - 1},auto) ` : "");
const ROWS = [1, 2, 3, 4]
  .map(
    (n) => `
${cartAt(n)}{grid-template-rows:${before(n)}minmax(auto,1fr) auto auto}
${cartAt(n)}>div:is(${holds("cart")}){grid-row:${n}/span 3}
${cartAt(n)}>div:is(${holds("sum")},${holds("group")}){grid-row:${n + 2}}
${formAt(n)}{grid-template-rows:${before(n)}minmax(auto,1fr)}`,
  )
  .join("");

/** The title takes the wall that is left over the cloth. */
const over = (least: string) => `container-type:size;min-height:calc(var(--up) + ${least});margin:0!important;padding-block:calc(var(--up) + .5rem) 1rem`;
/** The outfit keeps its place while a long cart scrolls beside it. A shop's own
 *  photos begin under the header, whatever is in them. */
const STANDS = `position:sticky;align-self:start;top:var(--up);height:calc(100svh - var(--t1-promo,0px) - var(--up));margin-top:var(--up)`;
const STANDS_CLEAR = `top:calc(var(--up) + .5rem);height:calc(100svh - var(--t1-promo,0px) - var(--up) - 2.25rem);margin:calc(var(--up) + .5rem) 1.5rem 1.75rem`;

const COMPUTER = `
@media (min-width:1024px){
:is(${page("cart")},${page("form")})>main{min-height:calc(var(--h) + var(--up));align-items:stretch}
${ROWS}
:is(${place("cart", "cart")},${place("cart", "cart")}>.schn-section,${CART}){display:grid;grid-template:subgrid/subgrid;grid-column:1/-1}
:is(${place("cart", "cart")}>.schn-section,${CART}){grid-row:1/-1}
${CART},${ORDER}>div{isolation:isolate;overflow:clip}
${CART}::before,${ORDER}>div::before{content:"";grid-area:1/1/-1/-1;z-index:-1;position:sticky;top:0;align-self:start;height:100svh;margin-bottom:calc(var(--t1-promo,0px) * -1);${room("d", "50% 60%")}}
${CART}>div:first-child{grid-area:1/1;align-items:stretch;gap:0;padding-inline:var(--pad);${over("7.5rem")}}
${CART}>div:first-child>p{font-size:1.25rem;font-weight:600;color:inherit}
${CART} h1 .fit{--fit-max:calc((100cqh - 2.25rem) / var(--stack) / var(--line,1))}
${CART}>ul{grid-area:2/1;--swatch:clamp(4rem,5.4vw,5rem);padding-top:.5rem}
${CART}>[data-worn]{grid-area:1/2/-1/3;${STANDS}}
${CART}>${FIGURE}{${STANDS_CLEAR}}
:is(${place("cart", "sum")},${place("cart", "group")}){grid-column:1;position:sticky;bottom:0;z-index:1}
${SUM}>[data-receipt-soft]{padding-block:.875rem 1rem}
${place("form", "form")}{grid-column:1;position:relative;z-index:1}
${place("form", "order")}{grid-column:1/-1}
:is(${place("form", "form")},${place("form", "form")}>.schn-section,${place("form", "order")},${place("form", "order")}>.schn-section,${ORDER},${FORM}){display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr)}
${FORM}>div{position:relative;isolation:isolate;grid-template-rows:minmax(auto,1fr) repeat(24,auto) auto;min-height:calc(var(--h) + var(--up))}
${FORM}>div::before{content:"";position:absolute;z-index:-1;grid-area:2/1/-1/-1;inset:0 calc(var(--pad) * -1);${CLOTH}}
${FORM} [data-checkout-style=soft]>div:first-child{grid-row:1;${over("9rem")}}
${FORM} h1 .fit{font-size:min(100cqh / 2.3,${lettersIn("100cqw")})}
${FORM} form>:first-child{margin-top:1.5rem!important}
${ORDER}>div{position:static;display:grid;grid-template:minmax(0,1fr)/var(--o-panel-w) minmax(0,1fr) clamp(13rem,18vw,21rem)}
${ORDER}>div>div:first-child,${ORDER}>div>p,${ORDER}>div>div.divide-dashed>div:last-child{${HIDE}}
${ORDER}>div>[data-worn]{grid-area:1/2;${STANDS}}
${ORDER}>div>${FIGURE}{${STANDS_CLEAR}}
${ORDER}>div>div.divide-dashed{grid-area:1/3;align-self:end;position:sticky;bottom:0;background:none;color:var(--t1o-ink);--bk-ink:var(--t1o-ink);--bk-ink-soft:var(--t1o-ink);padding-block:calc(var(--up) + 1rem) 2rem;padding-inline:1.25rem 1.75rem}
${ORDER} ul{gap:1rem}
${ORDER} li>div:first-child>div:nth-last-child(3){display:none}
${ORDER} li p:first-child{font-size:1.125rem;font-weight:800}
${ORDER} .divide-dashed .justify-between{flex-wrap:wrap;gap:0 .75rem}
${ORDER} .divide-dashed .justify-between>span{font-size:.9375rem}
${ORDER}>div>div.divide-dashed>div:nth-child(2){margin-top:1rem;padding-top:.75rem;box-shadow:inset 0 1px 0 color-mix(in srgb,var(--t1o-ink) 30%,transparent)}
}
`;

/** Nothing in it yet: the title on the wall, and under it a few pieces in the
 *  look's own cards. */
const NOTHING = `
${EMPTY}{min-height:calc(var(--h) + var(--up));padding-top:var(--up);${room("m", "50% 100%")}}
${EMPTY}>div:has(>[data-empty-pieces])>h1{padding-block:.75rem 1.25rem}
${EMPTY} [data-empty-pieces]>*{--tile:color-mix(in srgb,var(--bk-surface-alt) 48%,var(--t1o-white,#fff))}
${EMPTY} [data-empty-pieces]>:nth-child(2),${EMPTY} [data-empty-pieces="4"]>:nth-child(3){--tile:var(--bk-surface)}
${EMPTY} [data-empty-pieces] .t1o-card-photo:not([data-cut]) img{object-position:50% 25%}
${EMPTY} [data-empty-pieces="1"] .t1o-card-photo{aspect-ratio:auto;height:max(18rem,var(--h) - 5.25rem - var(--bar) - var(--text))}
@media (min-width:1024px){
${EMPTY}{${room("d", "50% 60%")}}
${EMPTY}>div:has(>[data-empty-pieces])>h1{top:0;padding-top:calc(var(--up) + 1.25rem);margin-top:calc(var(--up) * -1)}
${EMPTY} [data-empty-pieces]{margin-top:calc(var(--up) * -1)}
${EMPTY} [data-empty-pieces] .t1o-card-photo{aspect-ratio:5/4}
${EMPTY} [data-empty-pieces="1"]>*{flex-direction:row}
${EMPTY} [data-empty-pieces="1"] .t1o-card-photo{flex:none;width:min(62%,var(--h) * .8);height:auto;aspect-ratio:auto}
${EMPTY} [data-empty-pieces="1"] .t1o-card-text{flex:1;height:auto;padding:0 1.75rem 1.5rem}
${EMPTY} [data-empty-pieces="1"] .t1o-card-name{-webkit-line-clamp:3;font-size:clamp(1.5rem,2.2vw,2.5rem);font-weight:700}
${EMPTY} [data-empty-pieces="1"] .t1o-card-line{height:auto}
${EMPTY} [data-empty-pieces="1"] .t1o-card-price{font-size:clamp(2rem,3vw,3.25rem);line-height:1.4}
}
`;

const CSS = `${ORDERS_CSS}${WORN_CSS}${BASE}${PICKED}${WRITTEN}${TWO_LINES}${ANSWERS_CSS}${PHONE}${COMPUTER}${NOTHING}`.replace(/\n/g, "");

export function OutfitOrders({ cards }: { cards?: boolean }) {
  return (
    <>
      {cards && <OutfitStyle />}
      <style href="bk-t1_outfit-orders" precedence="bk-sections">
        {CSS}
      </style>
    </>
  );
}
