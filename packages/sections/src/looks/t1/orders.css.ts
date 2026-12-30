// The cart, the checkout and the empty cart, as the five looks share them.
// The sections are the shop's own (looks/order-pages), so this file only
// says where their parts stand. Colours, faces and the room are each look's
// (`--o-…` and `--t1-go` in its own order stylesheet).
//
// A computer keeps the buying side beside the stage, as the home page and
// the product page do: the pieces fill the stage as large tiles, and the
// title, the money and the one button stay in reach in the panel. On the
// checkout the form takes the panel and the same pieces stay beside it.
// A phone reads down: the pieces, then the money, with the button and the
// total always at the bottom of the screen.

import { FIT_CSS } from "../../helpers/fit";
import { PROMO_CSS } from "./page-parts";
import { DOTS, lead } from "./title-face";

const ROOT = "[data-store-root]";
/** A section says its own language (`dressAs`). */
const READS_RTL = ":is(:lang(ar),:lang(ckb),:lang(ku))";

/** One dressed section. Two attributes, so it wins over the utilities the
 *  shared markup carries. */
const on = (...parts: string[]) => `${ROOT} :is(${parts.map((p) => `[data-dressed=${p}]`).join()})`;
/** The page that holds it, and its wrapper there. */
const holds = (part: string) => `:has(>.schn-section>[data-dressed=${part}])`;
const page = (part: string) => `${ROOT}:has(>main>div>.schn-section>[data-dressed=${part}])`;
const place = (of: string, part: string) => `${page(of)}>main>div${holds(part)}`;

/** A line of the cart and of the checkout's summary: its photo (when the
 *  shop shows them), its words, and what stands at its end. */
const LINE = `${on("cart", "order")} li>div:first-child`;
const PHOTO = `${LINE}>div:nth-last-child(3)`;
const WORDS = `${LINE}>div:nth-last-child(2)`;
const END = `${LINE}>:last-child`;
const NAME = `${WORDS}>p:first-child`;
const PRICE = `${on("cart")} li>div:first-child>div:nth-last-child(2)>p:last-child`;

/** The one large button of a page. */
const GO = `${on("cart", "sum", "empty", "form", "thanks", "track")} .bg-bk-primary`;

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

const HIDE = "position:absolute;width:1px;height:1px;margin:0;padding:0;overflow:hidden;clip-path:inset(50%)";

/** The shopper's code: typed in one field, drawn as the form's are. A code
 *  that works lies on the same spot as a paper ticket. */
const CODE = `${on("sum")} [data-code-box]`;
/** The card that makes a cart a basket the family fills together. */
const TOGETHER = `${on("sum")}>[data-together]`;
/** The cart of somebody who is in one. */
const PART = `${on("group")} [data-group-part]`;

/** The page's money: the rows, the total, the promo code. */
const MONEY = `
${on("sum")}>div:first-child{${HIDE}}
${on("sum", "order")} .divide-dashed{padding:0;border:0;border-radius:0;background:none}
${on("sum", "order")} .divide-dashed>*{border:0!important}
${on("sum", "order")} .divide-dashed .justify-between{padding-block:.25rem}
${on("sum", "order")} .divide-dashed .justify-between>span{color:inherit;font-size:1rem;line-height:1.6;font-weight:500}
${on("sum", "order")} .divide-dashed .justify-between>span:last-child{font-weight:700}
${on("sum", "order")} [data-delivery-note]{margin:0;padding:0 0 .25rem;font-size:.875rem;color:inherit}
${on("sum")}>[data-receipt-soft]{padding:1rem 1rem .75rem}
${on("sum")}>[data-receipt-soft]>:last-child{${HIDE}}
${on("sum", "order")}[data-waiting] :is(bdi,.justify-between>span:last-child){visibility:hidden}
${CODE}{padding:0 0 .75rem}
${CODE}>div:first-child :is(label,p){color:inherit;font-size:.9375rem;font-weight:600;line-height:1.5}
${CODE}>div:first-child [role=alert]{color:var(--bk-danger)}
${CODE}>div:first-child button{color:inherit;font-size:.9375rem;font-weight:500;text-decoration:underline;text-underline-offset:.35em}
${CODE} div:has(>input){padding:0;border:0;border-radius:var(--t1-r,0);background:var(--o-field);box-shadow:none}
${CODE} div:has(>input:focus-visible){outline:3px solid var(--bk-ink);outline-offset:-3px}
${CODE} div:has(>input[aria-invalid=true]){box-shadow:inset 0 -3px 0 var(--bk-danger)}
${CODE} input{padding:0 .75rem;color:inherit;font-size:1.125rem;font-weight:700}
${CODE} input::placeholder{color:color-mix(in srgb,currentColor 70%,transparent);font-weight:500}
${CODE} input+button{min-width:0;padding:0 1rem;border-radius:0;background:none;color:inherit;font-size:1rem;text-decoration:underline;text-underline-offset:.35em}
${TOGETHER}{margin:0;padding:.5rem var(--pad) 1.5rem}
:is(${TOGETHER},${PART})>div{padding:0;border-radius:0;background:none;color:inherit}
:is(${TOGETHER},${PART}) h2{font-size:1.25rem;font-weight:800;line-height:1.45}
:is(${TOGETHER},${PART}) p{color:inherit;font-size:.9375rem;line-height:1.6}
:is(${TOGETHER},${PART}) p[role=alert]{color:var(--bk-danger)}
${TOGETHER} [type=submit]{border:0;border-radius:var(--t1-r,0);background:var(--o-field)}
${TOGETHER} label{border:0;border-radius:var(--t1-r,0);background:var(--o-field);box-shadow:none}
${TOGETHER} label:focus-within{outline:3px solid var(--bk-ink);outline-offset:-3px}
${TOGETHER} label>span{color:inherit;font-size:.875rem;font-weight:500}
${TOGETHER} label>input{color:inherit;font-size:1.125rem;font-weight:700}
${PART}{padding:1.25rem var(--pad) 1.5rem}
${PART} a{justify-content:space-between;min-height:var(--bar);padding-inline:1.125rem;border-radius:var(--t1-r,0);background:var(--t1-go);color:var(--t1-on-go);font-size:1.1875rem;font-weight:800}
${PART} button{margin-inline:0;padding-inline:0;font-size:1rem}
${PART} p[role=alert]{text-align:start}
${PART} [data-group-faces]>[style]{background:var(--t1-go)!important;color:var(--t1-on-go)}
${PART} [data-group-faces]>[style]+[style]{margin-inline-start:-.375rem}
`;

/** The square beside it: the shop's WhatsApp, or its phone. */
const SIDE = `${on("sum", "form", "thanks", "track")} :is([data-soft-whatsapp],[data-side])`;

const PRESSED = `${GO}>span>[data-order-press]`;

/** The words of a button that says no price. Where the button names how many
 *  letters it has (`--letters`), they keep to one line. */
const LONE = `${GO}>span>span:first-child:not([data-order-press],:has(>:nth-child(2)))`;

const BAR = `
${GO}{--o-say:1.1875rem;--o-cost:1.625rem;min-height:var(--bar);padding:.5rem 1.125rem calc(.5rem + env(safe-area-inset-bottom,0px));padding-inline-start:var(--pad);text-align:start;border-radius:0;background:var(--t1-go);color:var(--t1-on-go);box-shadow:none;transition:background-color .15s}
@media (hover:hover){${GO}:hover{background:color-mix(in srgb,var(--t1-go) 88%,black)}}
${GO}:active{transform:none}
${GO}:focus-visible{outline:3px solid currentColor;outline-offset:-7px;box-shadow:none}
${GO}>span{gap:.75rem}
${GO}>span>span:first-child{flex:1;flex-flow:row wrap;align-items:center;justify-content:space-between;gap:0 1rem;line-height:1.3}
${GO}>span>span:first-child>:first-child{font-size:var(--o-say);font-weight:800}
${LONE}{container-type:inline-size}
${LONE}>:first-child{font-size:clamp(min(.9375rem,var(--o-say)),100cqi/(var(--letters,1)*.5*var(--bk-display-wide,1.15)),var(--o-say))}
@media (max-width:339px){${GO}{--o-say:1.0625rem}}
${GO}>span>span:first-child>:nth-child(2){color:inherit;font-family:var(--bk-font-display);font-size:var(--o-cost);font-weight:900}
${GO}>span>span:first-child>:nth-child(2)>*{display:inline-block;white-space:nowrap}
${GO}>span>span:first-child>:nth-child(2)>:not(:last-child){margin-inline-end:.35em}
${GO} small{font-size:.55em}
${GO}>span>[aria-hidden]:not(.absolute){width:auto;height:auto;background:none}
${GO}>span>[aria-hidden] .material-symbols-outlined{font-size:1.75rem}
${GO}>span:has(>span:not([data-order-press])>:nth-child(2))>[aria-hidden]{display:none}
${PRESSED}:first-child{grid-template-columns:minmax(0,1fr);justify-items:stretch;text-align:start}
${PRESSED}:first-child>:nth-child(n){font-size:var(--o-say)}
${PRESSED} bdi{font-size:inherit;line-height:inherit}
${PRESSED}>.bk-press-left>span{flex-flow:row wrap;align-items:center;justify-content:space-between;gap:0 1rem;line-height:1.3}
${PRESSED}>.bk-press-left>span>:nth-child(2){color:inherit;font-family:var(--bk-font-display);font-size:var(--o-cost);font-weight:900}
${PRESSED}>:not(.bk-press-left)>span{flex-direction:row-reverse;justify-content:flex-end}
${PRESSED} svg{width:1.75rem;height:1.75rem}
${GO} .bk-press-fill{background:color-mix(in srgb,var(--t1-on-go) 14%,var(--t1-go))}
${SIDE}{display:flex;align-items:center;justify-content:center;min-height:var(--bar);width:var(--side);padding:0 0 env(safe-area-inset-bottom,0px);border:0;border-radius:0;background:var(--o-side,var(--bk-ink));color:var(--o-on-side,var(--bk-surface));font-size:0;gap:0}
${SIDE} svg{width:1.75rem;height:1.75rem;color:inherit}
${SIDE} .material-symbols-outlined{font-size:1.75rem}
${SIDE}:focus-visible{outline:3px solid currentColor;outline-offset:-7px;box-shadow:none}
${on("sum")}>div:last-child{display:flex;margin:0}
${on("sum")}>div:last-child>*{margin:0!important}
${on("sum")}>div:last-child>:first-child{flex:1;width:auto;min-width:0}
`;

const TILES = `
${on("cart", "order")} ul{display:grid;padding:0;border:0;border-radius:0;background:none;grid-template-columns:minmax(0,1fr)}
${on("cart", "order")} li{--tile:var(--o-tile-b);display:flex;flex-direction:column;min-width:0;border:0!important;background:var(--tile)}
${on("cart", "order")} li:nth-child(odd){--tile:var(--o-tile-a)}
${LINE}{flex:1;display:grid;gap:0;align-items:stretch;padding:0}
${PHOTO}{position:relative;justify-self:stretch;width:auto;height:auto;min-height:0;border-radius:0;background:none}
${WORDS}{display:flex;flex-direction:column;min-width:0}
${WORDS}>p{unicode-bidi:isolate;color:inherit}
${NAME}{-webkit-line-clamp:3;padding-top:.15em;margin-top:-.15em;font-size:1.0625rem;font-weight:700;line-height:1.4;text-wrap:balance;${DOTS}}
${WORDS}>p:not(:first-child){font-size:.9375rem;line-height:1.6}
${PRICE},${on("order")} li>div:first-child>span{margin:0;font-family:var(--bk-font-display);font-size:min(1.375rem,6vw);font-weight:800;line-height:1.4;white-space:nowrap}
${on("cart", "order")} li small{font-size:.6em;font-weight:500}
${on("cart")} [role=group]{direction:ltr;border:0;border-radius:var(--t1-r,0);background:var(--o-step,transparent)}
${on("cart")} [role=group]>span{min-width:1.75rem;font-size:1.0625rem}
${on("cart")} [role=group] .material-symbols-outlined{font-size:1.375rem}
${on("cart")} li>div:first-child>div:last-child>button{min-width:2.75rem;padding-inline:.25rem;color:inherit;font-size:.9375rem;font-weight:500;text-decoration:underline;text-underline-offset:.35em}
${on("cart")} li>div:first-child:not(:has(img))>div:nth-last-child(2)>p:last-child{margin-top:auto}
${on("cart")} li>div:nth-child(2){padding:0 1rem 1rem}
${on("cart")} [data-cart-wrap]{margin:0;padding:.25rem 0;border-radius:var(--t1-r,0);background:var(--o-step,transparent);color:inherit;font-size:1rem}
${on("cart")} [data-cart-wrap] small{color:inherit;font-size:.875rem;line-height:1.5}
${on("cart")} [data-cart-wrap]>i{background:color-mix(in srgb,var(--bk-ink) 45%,transparent)}
${on("cart")} [data-cart-wrap][aria-pressed=true]>i{background:var(--bk-ink)}
`;

/** A piece leaves the cart: the others glide into its room (helpers/glide),
 *  under the header and the bar. Each photo moves as a thing of its own; on a
 *  computer the words may change sides, so the old ones are gone before the
 *  new ones come. */
const GLIDE = `
@media (prefers-reduced-motion:no-preference){
${on("cart")} li,${on("cart")} li>div:first-child>div:nth-last-child(3){view-transition-name:match-element;view-transition-class:o-tile}
${on("cart")} li>div:first-child>div:nth-last-child(3){view-transition-class:o-tile o-photo}
${page("cart")} [data-section-type=site_header]{view-transition-name:o-head}
${on("sum")}>div:last-child{view-transition-name:o-bar}
::view-transition-group(.o-tile){animation-duration:.45s;animation-timing-function:cubic-bezier(.2,.8,.2,1)}
::view-transition-old(.o-tile),::view-transition-new(.o-tile){height:100%;object-fit:cover;object-position:50% 0}
}
@media (min-width:1024px) and (prefers-reduced-motion:no-preference){
::view-transition-old(.o-tile){animation-duration:.1s}
::view-transition-new(.o-tile){animation-duration:.25s;animation-delay:.12s}
::view-transition-old(.o-photo),::view-transition-new(.o-photo){animation-duration:.25s;animation-delay:0s}
}
`;

/** The pages with a form of fields. */
const FORMS = on("form", "track");
/** One field of the form: its words over it, its complaint under it, all on
 *  one ground. The phone number's complaint stands outside its label. */
const TELL = `${on("form")} form>div:has(>label.block)`;
const FIELD = `${FORMS} form :is(label.block,[data-testid=referral-field])`;
/** What the address was understood as, in the field's own box. */
const PLACE = `${on("form")} [data-address]`;
/** The points a shopper can spend. */
const POINTS = `${on("form")} form>div:has(>div>input[type=number])`;
/** What the shop still owes the shopper, taken off this order. */
const CREDIT = `${on("form")} form>[data-sorry-credit]`;
/** The shop's promise to call before it sends. */
const CALL = `${on("form")}>div>div:first-child:not([data-checkout-style])`;
/** The order button's own box. */
const ORDER = `${on("form")} form>div:has(>[type=submit])`;

const FORM = `
${on("form")}>div{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:repeat(24,auto) 1fr auto;max-width:none;margin:0;padding:0 var(--pad)}
${on("form")} [data-checkout-style=soft],${on("form")} form{display:contents}
${on("form")} [data-checkout-style=soft]>div:first-child{grid-column:1/-1;margin:.75rem 0 .25rem!important}
${on("form")} form>*{grid-column:1/-1;margin:.5rem 0 0!important}
${FIELD},${TELL},${POINTS}{position:relative;display:block;padding:0;border:0;border-radius:var(--t1-r,0);background:var(--o-field);box-shadow:none}
${FIELD}>:is(span,label):first-child{margin:0;padding:.5rem .75rem 0;color:inherit;font-size:.875rem;font-weight:500;line-height:1.5}
${FIELD}>span:first-child>span{color:inherit}
${FORMS} form :is(input,textarea){min-height:2.5rem;padding:0 .75rem .5rem;border:0;border-radius:var(--t1-r,0);background:transparent;color:inherit;font-size:1.125rem;font-weight:700;line-height:1.6;box-shadow:none}
${FORMS} form :is(input,textarea)::placeholder{color:color-mix(in srgb,currentColor 70%,transparent);font-weight:500}
${on("form")} [name=referral_code]:placeholder-shown{direction:inherit}
${FORMS} form textarea{display:block;min-height:4.25rem;resize:none;field-sizing:content}
${FIELD}:focus-within{outline:3px solid var(--bk-ink);outline-offset:-3px}
${FORMS} form :is(input,textarea):focus-visible{outline:none;box-shadow:none}
${FIELD}:has([aria-invalid=true]),${TELL}:has([aria-invalid=true]){box-shadow:inset 0 -3px 0 var(--bk-danger)}
${TELL}>label.block{background:none;box-shadow:none}
${FORMS} form :is(label,div)>[role=alert]{margin:0;padding:0 .75rem .625rem;font-size:.875rem;font-weight:700;line-height:1.5}
${FIELD}>[role=status]{margin:0;padding:0 .75rem .625rem;font-size:.9375rem;font-weight:600;line-height:1.5}
${FIELD}>[role=status]:not([data-referral-state=invalid]){color:inherit}
${on("form")} form label>div.flex{border:0;border-radius:0;background:none;direction:ltr;box-shadow:none}
${on("form")} form label>div.flex>span{padding:0 0 .5rem .75rem;background:none;color:inherit;font-family:var(--bk-font-body),sans-serif;font-size:1.125rem;font-weight:700;line-height:1.6;align-items:center}
${on("form")} form label>div.flex>input{padding-inline:.625rem .75rem}
${PLACE}{margin:0}
${PLACE}>div{padding:0 .75rem .875rem;border-radius:0;background:none;color:inherit}
${PLACE} p:not([role=alert]){color:inherit;line-height:1.5}
${PLACE} .text-xl{font-size:1.375rem;font-weight:800}
${PLACE} .underline{text-underline-offset:.35em}
${PLACE} .border-t{margin-top:.625rem;padding:0;border:0}
${PLACE} .border-t>p{font-size:1rem}
${PLACE} :is(.rounded-bk-pill,.rounded-bk-input){border:0;border-radius:var(--t1-r,0);background:var(--o-chip,var(--bk-surface-alt));color:inherit;font-size:1rem}
${PLACE} button.rounded-bk-pill:active{background:var(--bk-ink);color:var(--bk-surface)}
${on("form")} [data-address-box] [data-road-notice]{margin:0 .75rem .875rem;padding:0;border:0;border-radius:0;background:none;color:inherit}
${on("form")} [data-checkout-delivery-when]>span:first-child{display:block;margin:.5rem 0 .375rem;color:inherit;font-size:1rem;font-weight:700;line-height:1.5}
${on("form")} [data-delivery-chips]{gap:.5rem;margin-inline:calc(var(--out) * -1);padding-inline:var(--out);scroll-padding-inline:var(--out)}
${on("form")} [data-delivery-chips]>button{--tw-ring-inset:inset}
${on("form")} [data-checkout-delivery-when]>[role=alert]{padding:.375rem 0 0}
${on("form")} [data-delivery-chip]{padding:.625rem .875rem;border-radius:var(--t1-r,0);background:var(--o-field);scale:none}
${on("form")} [data-delivery-chip]>span{color:inherit;opacity:1;font-size:.9375rem}
${on("form")} [data-delivery-chip]>span:first-child{font-size:1.0625rem;font-weight:700}
${on("form")} [data-delivery-chip][aria-pressed=true]{background:var(--bk-ink)}
${POINTS}>div:first-child{padding:.25rem .75rem 0}
${POINTS}>div:first-child>span{font-family:var(--bk-font-body);font-size:1rem;font-weight:700}
${POINTS}>div:first-child>button{font-family:var(--bk-font-body);font-size:1rem;font-weight:700;text-underline-offset:.35em}
${POINTS} input{width:8rem;appearance:textfield}
${POINTS} input::-webkit-inner-spin-button{display:none}
${POINTS}>div+div>span{padding:0 .75rem .5rem;font-family:var(--bk-font-body);font-size:.9375rem;font-weight:600}
${on("form")} fieldset{order:1;padding:0}
${on("form")} fieldset>legend{${HIDE}}
${on("form")} fieldset>div{min-height:1.5rem;margin:0;padding:0;gap:.75rem;border:0;background:none}
${on("form")} fieldset>div>span:nth-child(2){font-size:1rem;font-weight:700}
${on("form")} fieldset>div>:last-child{display:none}
${CALL}{order:2;grid-column:1/-1;gap:.75rem;padding:0 0 1rem;border-radius:0;background:none}
${CALL} p{font-family:var(--bk-font-body);font-size:1rem;font-weight:700;line-height:1.5;text-wrap:balance}
${CALL} p+p{font-size:.9375rem;font-weight:400;color:inherit}
${on("form")} [data-testid=welcome-back]{gap:.75rem;padding:0 0 .25rem;border-radius:0;background:none;color:inherit;font-size:.9375rem;line-height:1.6}
${on("form")} [data-testid=welcome-back]>span>:first-child{display:none}
${on("form")} [data-testid=welcome-back]>button{min-height:2.75rem;font-weight:700;text-underline-offset:.35em}
${on("form")} [data-points-to-earn]{gap:.75rem;order:1;color:inherit;font-size:1rem}
${on("form")} [data-points-to-earn]>:first-child{font-size:1.5rem}
${CREDIT}{align-items:flex-start;gap:.75rem;padding:0;border-radius:0;background:none;color:inherit;font-size:1rem;line-height:1.5}
${CREDIT}>:first-child{color:inherit;font-size:1.5rem}
${CREDIT},${on("form")} form>:is(fieldset,[data-points-to-earn]),${CALL}{margin:.875rem 0 0!important}
${on("form")} form>:is([role=alert],p[role=status]:not([data-sorry-credit]),p:not([class*=flex])){order:3;position:sticky;bottom:var(--bar);z-index:20;margin-inline:calc(var(--out) * -1)!important;padding:.75rem var(--out);background:var(--o-field);font-size:1rem;font-weight:700;line-height:1.5}
${ORDER}{order:4;grid-area:-2/1;position:sticky;bottom:0;z-index:20;margin:0!important;margin-inline:calc(var(--pad) * -1) min(0px,calc(var(--side) - var(--pad)))!important}
${ORDER}:last-child{margin-inline-end:calc(var(--pad) * -1)!important}
${on("form")} form>[data-soft-whatsapp]{order:4;grid-area:-2/2;justify-self:end;position:sticky;bottom:0;z-index:20;margin:0!important;margin-inline-end:calc(var(--pad) * -1)!important}
${on("form")} form :is(input,textarea){scroll-margin-block:7rem}
`;

/** A few of the shop's pieces beside an empty cart, in the look's cards. */
const FEW = `${on("empty")} [data-empty-pieces]`;
const BESIDE_FEW = `${on("empty")}>div:has(>[data-empty-pieces])`;

/** Words only: they fill the screen. With pieces the page is the cart it will
 *  be once one is in it: its title, the pieces, the bar. */
const EMPTY = `
${on("empty")}{--h:calc(100svh - var(--t1-promo,0px) - var(--o-top));display:flex;flex-direction:column;min-height:var(--h)}
${on("empty")}>div{flex:1;display:flex;flex-direction:column;align-items:stretch;gap:0;max-width:none;margin:0;padding:0;border-radius:0;background:none;text-align:start}
${on("empty")}>div>.material-symbols-outlined{display:none}
${on("empty")} h1{flex:1;display:grid;align-content:center;padding:1rem .75rem}
${on("empty")} h1 .fit{--fit-max:calc((var(--h) - var(--bar) - 3rem) / var(--stack) / var(--line,1))}
${BESIDE_FEW}>h1{flex:none}
${FEW}{flex:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
${BESIDE_FEW}>.bg-bk-primary{position:sticky;bottom:0;z-index:20}
@media (max-width:1023px){
${BESIDE_FEW}>h1{display:block;padding:.5rem 1rem .625rem;font-size:clamp(2.5rem,13.4vw,3.25rem);line-height:1.35;text-wrap:balance}
${BESIDE_FEW}>h1 :is(.fit,.fit>span,.fit>span>span){display:inline;width:auto;inline-size:auto;font-size:inherit;container-type:normal}
${BESIDE_FEW}>h1 .fit::after{content:none}
}
@media (min-width:1024px){
${BESIDE_FEW}{display:grid;grid-template-columns:var(--o-panel-w) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
${BESIDE_FEW}>h1{grid-area:1/1;align-self:start;position:sticky;top:var(--o-top);padding:1.25rem var(--pad) 0}
${BESIDE_FEW}>h1 .fit{--fit-max:calc((var(--h) - var(--bar) - 4rem) / var(--stack) / var(--line,1))}
${BESIDE_FEW}>.bg-bk-primary{grid-area:1/1;align-self:end}
${FEW}{grid-area:1/2;grid-auto-rows:minmax(var(--h),auto)}
}
${FEW}>:last-child:nth-child(odd){grid-column:1/-1}
@media (min-width:1280px){
${FEW}[data-empty-pieces="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
${FEW}[data-empty-pieces="3"]>:last-child{grid-column:auto}
}
`;

/** The pages that open in the look's room: a poster, and what it is about
 *  standing in front of it (the ordered pieces, or their parcel). Where the
 *  header lies over the room, `--over` is its height. */
const IN_ROOM = on("thanks", "track");
const STAGE = `${IN_ROOM}>div>[data-order-stage]`;
const PARCEL = `${STAGE}>[data-order-parcel]`;

const THANKS_IN = `${on("thanks")}>div`;
const PIECES = `${STAGE}>[data-thanks-pieces]`;
/** That the order arrived, its number, and whom the shop will call. */
const SAID = `${THANKS_IN}>[data-thanks-said]`;
/** The receipt and the steps after it. */
const TOLD = `${THANKS_IN}>:is([data-recap-style],[data-steps-style])`;
/** When it arrives; the code to give a friend. */
const ASIDE = `${THANKS_IN}>[data-thanks-aside]`;
/** The way to follow the order, and the shop's WhatsApp. */
const LINKS = `${THANKS_IN}>div:last-child`;
/** The step where shoppers check their own number and address. It opens with
 *  the words that the order arrived, so they are not said again under it. Its
 *  button holds the bar until it has been passed; then the links do, and they
 *  are quiet as long as the step is open. */
const CHECK = `${THANKS_IN}>[data-self-confirm=open]`;

/** The thank-you page: the room first, then what happens now, with the way
 *  to follow the order in the bar. The words stand on the pieces, which take
 *  the height that is left, and at least their own share of it (`--least`);
 *  words with letters that hang under the line keep them clear. */
const THANKS = `
${STAGE}>h1 .fit:last-child>span>span{margin-bottom:-.1em}
${STAGE}>h1 [data-hangs]>.fit{--fit-max:calc(var(--free) * .34 / var(--stack))}
${STAGE}>h1 [data-hangs]>.fit:last-child>span>span{margin-bottom:.24em}
${PIECES}{--least:0%;position:relative;flex:1 0 var(--least);display:flex;align-items:flex-end;justify-content:center;container-type:size}
${PIECES}>span{position:relative;flex:none;width:min(80cqh,100cqw / var(--n));height:100cqh;overflow:hidden}
${[1, 2, 3, 4].map((n) => `${STAGE}>[data-thanks-pieces="${n}"]{--n:${n}}`).join("")}
${SAID}{display:grid;gap:.25rem;padding-top:2rem}
${SAID}>p:first-child{font-size:1.625rem;font-weight:900;line-height:1.4}
${SAID}>p+p{font-size:1rem;line-height:1.7;text-wrap:pretty}
${SAID} :is(div,p).items-center{align-items:flex-start}
${SAID} :is(div,p).justify-center{justify-content:flex-start}
${SAID}>button{justify-self:start}
${SAID} :is(a[download],button[style]){border:0!important;background:var(--o-field)!important}
${THANKS_IN}>[data-self-confirm=waiting]{display:grid;align-content:start;gap:.75rem;min-height:13.5rem}
${THANKS_IN}>[data-self-confirm=waiting]>i{width:64%;height:2.25rem;background:var(--o-field)}
${THANKS_IN}>[data-self-confirm=waiting]>i+i{width:46%;height:3.25rem}
${THANKS_IN}>[data-self-confirm=waiting]>i+i+i{width:86%}
${CHECK}{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;margin:0;padding-inline:0;padding-bottom:0;border:0;border-radius:0;background:none;color:inherit}
${CHECK}>h2{grid-column:1/-1;margin:0 var(--pad);font-size:1.625rem;text-align:start}
${CHECK}>dl{grid-area:2/1/auto/-1;margin:.25rem var(--pad) 1rem}
${CHECK}>dl>div{padding:.25rem 0;border:0!important;text-align:start}
${CHECK} dt{color:inherit;font-size:.9375rem;font-weight:500;line-height:1.5}
${CHECK} dd{font-size:1.125rem;line-height:1.5;text-wrap:pretty;unicode-bidi:isolate}
${CHECK} dl>:is(:first-child,:last-child) dd{font-family:var(--bk-font-display);font-size:1.625rem;font-weight:900;line-height:1.3}
${CHECK} dd small{font-size:.65em;font-weight:500}
${CHECK}>a{grid-area:2/2;z-index:1;min-height:2.75rem;margin:-.375rem var(--pad) 0;font-size:1rem}
${CHECK}>[role=alert]{grid-area:3/1/auto/-1;position:sticky;bottom:var(--bar);z-index:21;margin:0;padding:.75rem var(--pad);background:var(--o-field);font-size:1rem;text-align:start}
${CHECK}>button{grid-area:4/1/auto/-1;position:sticky;bottom:0;z-index:21;margin:0}
${CHECK}>p:last-child{grid-area:5/1/auto/-1;margin:.625rem var(--pad) 0;color:inherit;font-size:.9375rem;text-align:start}
${THANKS_IN}>a[data-self-confirm=done]{margin-top:1rem;padding:.75rem 1rem;border:0;border-radius:var(--t1-r,0);background:var(--o-field)}
${THANKS_IN}>a[data-self-confirm=done] span{color:inherit;text-align:start}
${THANKS_IN}>a[data-self-confirm=done]>span>span:first-child{font-size:1.125rem}
${THANKS_IN}>a[data-self-confirm=done]>span>span+span{font-size:.9375rem;line-height:1.5}
${THANKS_IN}:has(>:is([data-self-confirm=open],[data-self-confirm=waiting]))>[data-thanks-said]>p:first-child{display:none}
${THANKS_IN}:has(>[data-self-confirm=waiting])>div:last-child>:not(:last-child){visibility:hidden}
${THANKS_IN}:has(>[data-self-confirm=open])>div:last-child>.bg-bk-primary{--t1-go:var(--o-field);--t1-on-go:var(--bk-ink)}
${on("thanks")} [data-order-number]>button{min-width:2.75rem;min-height:2.75rem;font-size:1rem;font-weight:700;text-decoration:underline;text-underline-offset:.35em}
${on("thanks")} [data-order-number]>button:focus-visible{outline:3px solid var(--bk-ink);outline-offset:2px}
${TOLD}{padding-top:2rem}
${TOLD}>div:first-child{align-items:flex-start;margin:0 0 .5rem;text-align:start}
${on("thanks")} h2{font-size:1.5rem;font-weight:900;line-height:1.4;color:inherit}
${on("thanks")} .divide-dashed{padding:0;border:0;border-radius:0;background:none}
${on("thanks")} .divide-dashed>*{border:0!important}
${on("thanks")} .divide-dashed .justify-between{align-items:baseline;padding-block:.25rem}
${on("thanks")} .divide-dashed .justify-between>span{color:inherit;font-size:1rem;line-height:1.6;font-weight:500}
${on("thanks")} .divide-dashed .justify-between>span:last-child{font-weight:700}
${on("thanks")} .divide-dashed>.justify-between:last-child>span:last-child{font-size:1.625rem;font-weight:900}
${on("thanks")} .divide-dashed small{font-size:.75em;font-weight:500}
${on("thanks")} .divide-dashed .justify-between bdi+*,${on("thanks")} .divide-dashed .justify-between>span>bdi{color:inherit;font-size:inherit}
${on("thanks")} ol{display:grid;gap:1rem}
${on("thanks")} ol>li{margin:0}
${on("thanks")} ol>li>div{padding:0;background:none!important}
${on("thanks")} ol>li>div>span{display:none}
${on("thanks")} ol>li p:first-child{font-size:1.125rem;font-weight:700;line-height:1.5}
${on("thanks")} ol>li p+p{margin:0;font-size:1rem;line-height:1.65;color:inherit}
${ASIDE}{margin-top:2rem;padding:1rem;border-radius:var(--t1-r,0);background:var(--o-field);text-align:start}
${ASIDE}:has(>.material-symbols-outlined){display:flex;gap:.75rem}
${ASIDE} p{color:inherit;font-size:1rem;line-height:1.6}
${ASIDE}>p:first-child,${ASIDE}>div>p+p{font-family:var(--bk-font-display);font-size:1.25rem;font-weight:800;line-height:1.5}
${ASIDE} :is(a,button){min-height:3rem;border:0!important;border-radius:var(--t1-r,0)!important;box-shadow:none!important}
${ASIDE} button{background:var(--o-panel)!important}
${ASIDE} a{background:var(--o-side,var(--bk-ink))!important;color:var(--o-on-side,var(--bk-surface))!important}
${LINKS}{display:contents}
${LINKS}>:last-child{grid-column:1/-1;justify-self:start;min-height:2.75rem;margin:1.25rem var(--pad);color:inherit;font-size:1rem}
${LINKS}>.bg-bk-primary{grid-area:-2/1/auto/-1;position:sticky;bottom:0;z-index:20;width:auto}
${LINKS}>.bg-bk-primary:is(a)>span>span:first-child>:first-child{font-family:var(--bk-font-body);font-weight:700}
${LINKS}>[data-soft-whatsapp]{grid-area:-2/2;position:sticky;bottom:0;z-index:20}
${LINKS}>[data-soft-whatsapp]+.bg-bk-primary{grid-column:1}
@media (max-width:639px){
${STAGE}>:is([data-thanks-pieces="3"],[data-thanks-pieces="4"]){display:grid;justify-content:stretch;align-items:stretch;grid-template:repeat(2,minmax(0,1fr))/3fr 2fr}
${STAGE}>[data-thanks-pieces="4"]{grid-template-columns:1fr 1fr}
${STAGE}>:is([data-thanks-pieces="3"],[data-thanks-pieces="4"])>span{width:auto;height:auto}
${STAGE}>[data-thanks-pieces="3"]>span:first-child{grid-row:1/-1}
}
@media (prefers-reduced-motion:no-preference){
${PIECES}>span{animation:o-rise .8s cubic-bezier(.2,.8,.2,1) backwards}
${CHECK}>button{animation:o-up .45s cubic-bezier(.2,.8,.2,1) backwards}
${CHECK}>:is(h2,dl,a),${THANKS_IN}>a[data-self-confirm=done]{animation:o-show .3s backwards}
${THANKS_IN}>[data-self-confirm=waiting]>i{animation:o-show .9s .15s infinite alternate}
${[2, 3, 4].map((n) => `${PIECES}>:nth-child(${n}){animation-delay:${(n - 1) * 90}ms}`).join("")}
}
[data-bk-motion=reduce] [data-thanks-pieces]>span{animation-delay:0s!important}
@keyframes o-rise{from{transform:translateY(101cqh)}}
@keyframes o-up{from{transform:translateY(100%)}}
@keyframes o-show{from{opacity:0}}
`;

/** The room first, then the words, with the page's button in the bar. The
 *  first words after the room stand closer than those further down, so these
 *  rules come after the pages' own. */
const ROOM = `
${IN_ROOM}{--over:0px;--free:clamp(21rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 13.5rem,42rem)}
${IN_ROOM}>div{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:repeat(24,auto) 1fr auto;max-width:none;margin:0}
${IN_ROOM}>div>*{grid-column:1/-1;min-width:0;margin:0;margin-inline:var(--pad)}
${STAGE}{position:relative;isolation:isolate;display:flex;flex-direction:column;height:calc(var(--free) + var(--over));margin:0;padding-top:var(--over);overflow:clip}
${STAGE}>h1{min-height:0;padding:calc(var(--free) * .08) .5rem 0}
${STAGE}>h1 .fit{--fit-max:calc(var(--free) * .44 / var(--stack))}
${PARCEL}{flex:1;min-height:0;container-type:size;display:flex;align-items:flex-end;margin-block:.5rem 1.5rem}
${PARCEL}>.bk-parcel{--u:min(100cqh / 162,100cqw / 230);--foot:calc(14*var(--u));flex:none;box-sizing:content-box;width:calc(230*var(--u));margin-bottom:calc(-1*var(--foot));border-bottom:var(--foot) solid transparent}
${STAGE}+*{padding-top:1rem}
${IN_ROOM} [data-order-number]{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 .5rem;align-items:end;margin-top:.625rem}
${IN_ROOM} [data-order-number]>span{grid-column:1/-1;font-size:.9375rem;font-weight:500}
${IN_ROOM} [data-order-number]>code{justify-self:start;font-size:min(2.125rem,9.2vw);font-weight:900;line-height:1.3;direction:ltr;unicode-bidi:isolate}
`;

const TRACK_IN = `${on("track")}>div`;
/** The phone's latest orders, to pick from. */
const ORDERS = `${TRACK_IN}>[data-track-orders]`;
const SAYS = `${TRACK_IN}>[data-track-says]`;
const STEPS = `${TRACK_IN}>[data-track-steps]`;
/** The page's button, and beside it the way to reach the shop. */
const TRACK_BAR = `${on("track")} [data-track-bar]`;

/** The number the shopper may not have at hand: closed, it stands where its
 *  field will be, at the field's own height, so nothing moves when it opens. */
const ADD = `${on("track")} [data-track-add]`;
/** A line of plain words to press. */
const LINK = `${on("track")} :is([data-track-alone],[data-track-for]>button)`;

/** The tracker: where the order is, over its own parcel. Before a search the
 *  fields stand there, so the room leaves them their height. */
const TRACK = `
${on("track")}:has(form){--free:clamp(15rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 14.25rem - var(--more,0px),38rem)}
${on("track")}:has([data-track-alone]){--more:2.5rem}
${TRACK_IN}{min-height:calc(100svh - var(--t1-promo,0px) - var(--o-top) + var(--over))}
${STAGE}>h1:focus{outline:none}
${on("track")} form{display:contents}
${on("track")} form>*{grid-column:1/-1;margin:.5rem var(--pad) 0}
${on("track")} form>p{margin-bottom:.25rem;padding-top:.875rem;font-size:1.0625rem;font-weight:700;line-height:1.5;text-wrap:balance}
${on("track")}${READS_RTL} form input{text-align:right}
${ADD}{display:flex;align-items:center;justify-content:space-between;gap:.75rem;min-height:4.3125rem;padding:0 .75rem;border-radius:var(--t1-r,0);background:color-mix(in srgb,var(--o-field) 55%,transparent);font-size:1rem;font-weight:700;text-align:start}
${ADD} .material-symbols-outlined{font-size:1.75rem}
${LINK}{justify-self:start;min-height:2.75rem;font-size:1rem;font-weight:700;text-decoration:underline;text-underline-offset:.35em}
${on("track")} form>[data-track-alone]{margin-block:-.375rem}
:is(${ADD},${LINK}):focus-visible{outline:3px solid var(--bk-ink);outline-offset:2px}
${TRACK_BAR}{grid-area:-2/1/auto/-1;position:sticky;bottom:0;z-index:20;display:flex;align-items:flex-end;margin:0}
${TRACK_BAR}[data-quiet],${SAYS}>div{--t1-go:var(--o-field);--t1-on-go:var(--bk-ink)}
${TRACK_BAR}>:is(a:not([data-side]),button,div){flex:1;min-width:0;margin:0}
${on("track")} div:has(>button+[role=alert]){display:flex;flex-direction:column-reverse}
${on("track")} button+[role=alert]{margin:0;padding:.75rem var(--pad);background:var(--o-field);font-size:1rem;line-height:1.5}
${SAYS}{display:grid;gap:.25rem;padding-top:1.25rem}
${SAYS}>p{font-size:1rem;line-height:1.7;text-wrap:pretty}
${SAYS}>p:first-child{font-size:1.25rem;font-weight:700;line-height:1.6}
${SAYS}>div{margin:.75rem 0 0}
${SAYS} .bg-bk-primary{--bar:3.5rem;padding-inline:1rem}
${STAGE}+[data-track-orders]{padding-top:0}
${ORDERS}{display:flex;margin:0;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;background:var(--o-field)}
${ORDERS}>button{flex:1 0 11rem;display:grid;align-content:space-between;gap:.75rem;min-height:6.25rem;padding-block:.75rem;padding-inline:var(--pad) .75rem;scroll-snap-align:start;text-align:start}
${ORDERS}>button>:first-child{font-size:1.0625rem;font-weight:700;line-height:1.4}
${ORDERS}>button>:last-child{display:flex;flex-wrap:wrap;gap:0 .75rem;font-size:.875rem;line-height:1.5}
${ORDERS}>[aria-pressed=true]{background:var(--o-side,var(--bk-ink));color:var(--o-on-side,var(--bk-surface))}
${ORDERS}>button:focus-visible{outline:3px solid currentColor;outline-offset:-6px}
${STEPS}{display:grid;gap:.25rem;padding:0;padding-top:2rem}
${STEPS}>li{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:2.75rem;padding-inline:.875rem;font-size:1rem;font-weight:500;line-height:1.4}
${STEPS}>[data-reached]{background:var(--o-field)}
${STEPS}>[aria-current]{min-height:4.5rem;background:var(--o-side,var(--bk-ink));color:var(--o-on-side,var(--bk-surface));font-size:1.375rem;font-weight:900}
${STEPS} .material-symbols-outlined{font-size:1.25rem}
${STEPS}>[aria-current] .material-symbols-outlined{font-size:1.875rem}
${on("track")} [data-road-notice]{margin-top:2rem;padding:1rem;border:0;border-radius:var(--t1-r,0);background:var(--o-field);color:inherit}
${on("track")} [data-road-notice]>span{width:auto;height:auto;background:none}
${on("track")} [data-road-notice] p{font-size:1rem;line-height:1.6;text-align:start}
${on("track")} [data-order-number]{margin-top:2rem}
${on("track")} [data-order-number]>strong{font-size:1.625rem;font-weight:900;line-height:1.4;unicode-bidi:isolate}
${on("track")} [data-order-number]>p{grid-column:1/-1;font-size:1rem;line-height:1.6;unicode-bidi:isolate}
${TRACK_IN}>[data-tracker-live]{display:flex;flex-wrap:wrap;gap:0 1rem;margin-top:.75rem;font-size:.9375rem;line-height:1.6}
${TRACK_IN}>[data-tracker-live=on]>:first-child::before{content:"";display:inline-block;width:.5rem;height:.5rem;margin-inline-end:.5rem;border-radius:50%;background:currentColor}
${TRACK_IN}>[data-track-for]{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 1rem;margin-block:.25rem 1.25rem;font-size:1rem;line-height:1.6}
${TRACK_IN}>[data-track-for]>:nth-child(3){grid-column:1/-1;font-size:.9375rem;text-wrap:pretty}
`;

/** What was found takes the place of the question: the parcel grows out of
 *  the small one, and the new words come when the old ones are gone. */
const FOUND = `
@media (prefers-reduced-motion:no-preference){
${page("track")} [data-section-type=site_header]{view-transition-name:o-head}
${TRACK_BAR}{view-transition-name:o-bar}
${on("track")} .bk-parcel{view-transition-name:o-parcel}
${on("track")} :is(h1,form>:not([data-track-bar])),${TRACK_IN}>:not([data-order-stage],form,[data-track-bar]){view-transition-name:match-element;view-transition-class:o-words}
::view-transition-group(o-parcel){animation-duration:.5s;animation-timing-function:cubic-bezier(.2,.8,.2,1)}
::view-transition-old(o-parcel),::view-transition-new(o-parcel){height:100%}
::view-transition-group(o-head),::view-transition-group(o-bar){z-index:1}
::view-transition-old(.o-words){animation-duration:.12s}
::view-transition-new(.o-words){animation-duration:.3s;animation-delay:.12s}
}
`;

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

const PHONE = `
@media (max-width:1023px){
${page("sum")}{padding-bottom:calc(var(--o-bar) + env(safe-area-inset-bottom,0px))}
${place("sum", "sum")}{content-visibility:visible}
${place("sum", "sum")}>.schn-section{opacity:1!important;transform:none!important;will-change:auto!important;transition:none!important}
${on("sum")}>div:last-child{position:fixed;inset:auto 0 0;z-index:30}
${on("cart")}>div:first-child{flex-flow:row wrap;align-items:baseline;justify-content:space-between;gap:0 1rem;margin:0;padding:.5rem 1rem .625rem}
${on("cart")} h1{width:auto;font-size:3.25rem;line-height:1.35}
${on("cart")} h1 :is(.fit,.fit>span,.fit>span>span){display:inline;width:auto;inline-size:auto;font-size:inherit;container-type:normal}
${on("cart")} h1 .fit{font-size:min(1em,(100vw - 2rem)/(var(--longest,8)*.52*var(--bk-display-wide,1.15)))}
${on("cart")} h1 .fit::after{content:none}
${on("cart")}>div:first-child>p{font-size:1.0625rem;font-weight:600;white-space:nowrap;color:inherit}
${page("form")}>main{display:flex;flex-direction:column;min-height:calc(100svh - var(--t1-promo,0px) - var(--o-top))}
${place("form", "order")}{order:-1}
:is(${place("form", "form")},${place("form", "form")}>.schn-section,${on("form")}){flex:1;display:grid;grid-template-columns:minmax(0,1fr)}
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
@media (max-width:339px){${on("cart")} [role=group]>button{min-width:2.25rem}}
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
${on("form", "order")}{--pad:max(1rem,calc(50vw - 19rem))}
}
`;

/** The rows a page's own two sections share, whichever place the merchant
 *  gives them among the others. */
const sameRow = (a: string, b: string) =>
  [1, 2, 3, 4].map((n) => `${ROOT}>main:has(>div:nth-child(${n})>.schn-section>[data-dressed=${a}])>div:is(${holds(a)},${holds(b)}){grid-row:${n}}`).join("");

/** On a laptop the whole answer fits over the thank-you page's bar. A longer
 *  order slides under it, and while it does its last line fades out there. */
const ANSWER = `
@media (min-width:1024px){
${LINKS}>:is(.bg-bk-primary,[data-soft-whatsapp]){container-type:scroll-state}
@container scroll-state(stuck:bottom){
${LINKS}>:is(.bg-bk-primary,[data-soft-whatsapp])::before{content:"";position:absolute;inset:auto 0 100%;height:2.5rem;background:linear-gradient(to top,var(--o-fade,var(--o-panel)),transparent);pointer-events:none}
}
}
@media (min-width:1024px) and (max-height:62rem){
${SAID}{gap:.25rem}
${TOLD}{padding-top:1.125rem}
${TOLD}>div:first-child{margin-bottom:.125rem}
${on("thanks")} ol{gap:.5rem}
${on("thanks")} .divide-dashed .justify-between{padding-block:.125rem}
}
`;

const COMPUTER = `
@media (min-width:1024px){
:is(${page("cart")},${page("form")}){display:block}
:is(${page("cart")},${page("form")})>main{--h:calc(100svh - var(--t1-promo,0px) - var(--o-top));display:grid;grid-template-columns:var(--o-panel-w) minmax(0,1fr);align-items:start}
:is(${page("cart")},${page("form")})>main>div{grid-column:1/-1;min-width:0}
${sameRow("cart", "sum")}${sameRow("cart", "group")}${sameRow("form", "order")}
${IN_ROOM}{--free:calc(100svh - var(--o-top) - var(--t1-promo,0px))}
${IN_ROOM}>div{grid-template-columns:calc(var(--o-panel-w) - var(--side)) var(--side) minmax(0,1fr);min-height:calc(var(--free) + var(--over))}
${IN_ROOM}>div>*,${LINKS}>:last-child,${LINKS}>.bg-bk-primary{grid-column:1/3}
${STAGE}{grid-area:1/3/-1/4;align-self:start;position:sticky;top:calc(var(--o-top) - var(--over));height:calc(100svh - var(--o-top) + var(--over))}
${STAGE}>h1{padding:calc(var(--free) * .1) clamp(.75rem,1.4vw,1.5rem) 0}
${STAGE}>h1 :not([data-hangs])>.fit{--fit-max:calc(var(--free) * .52 / var(--stack))}
${STAGE}>h1:not(:has([data-hangs]))+[data-thanks-pieces]{--least:57%}
${STAGE}>h1:not(:has([data-hangs]))+[data-thanks-pieces="1"]{--least:60%}
${PARCEL}{margin-block:1rem calc(2rem + var(--t1-promo,0px))}
${SAID}{gap:.5rem}
${STAGE}+*{padding-top:calc(var(--over) + 1.25rem)}
${STAGE}+a[data-self-confirm=done]{margin-top:calc(var(--over) + 1.25rem);padding-top:.75rem}
${SAID}>p:first-child,${CHECK}>h2{font-size:clamp(1.375rem,min(2.6vw,4.2vh),3rem);line-height:${lead(1.25)}}
${CHECK} dl>:is(:first-child,:last-child) dd{font-size:clamp(1.625rem,2.1vw,2.5rem)}
${IN_ROOM} [data-order-number]>code{font-size:clamp(2rem,2.6vw,3rem)}
${on("track")}:has(form){--free:calc(100svh - var(--o-top) - var(--t1-promo,0px))}
${on("track")} form>*{grid-column:1/3}
${TRACK_IN}:has(>form){grid-template-rows:auto 1fr repeat(23,auto) auto}
${on("track")} form>p{padding-top:calc(var(--over) + 1.25rem);font-size:clamp(1.375rem,min(2.6vw,4.2vh),3rem);font-weight:900;line-height:${lead(1.25)}}
${on("track")} form>p+*{align-self:end}
${on("track")} form>[data-track-alone]{align-self:start}
${on("track")} form>label+:is(label,button){margin-bottom:calc(var(--pad) + var(--t1-promo,0px))}
${TRACK_BAR}{grid-column:1/3}
${SAYS}>p:first-child{font-size:clamp(1.25rem,1.6vw,1.875rem);line-height:1.5}
${STAGE}+[data-track-orders]{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin-top:var(--over);padding-top:0;overflow:visible}
${ORDERS}>:last-child:nth-child(odd){grid-column:1/-1}
${ROOT}:has(>main>div>.schn-section>:is([data-dressed=cart],[data-dressed=form])${READS_RTL})>main{direction:rtl}
${on("cart")}{display:grid;grid-template-columns:var(--o-panel-w) minmax(0,1fr);min-height:var(--h);background:var(--o-panel)}
${on("cart")}>div:first-child{position:sticky;top:var(--o-top);align-self:start;align-items:stretch;gap:.25rem;margin:0 0 calc(var(--o-under,22rem) + var(--code,0rem) - 9.5rem);padding:1.25rem var(--pad) 0}
${on("cart")} h1 .fit{--fit-max:calc(min(clamp(7rem,32svh,20rem),100svh - var(--o-under,22rem) - var(--code,0rem)) / var(--stack) / var(--line,1))}
${ROOT}:has([data-code-box]){--code:6rem}
${on("cart")}>div:first-child>p{padding-inline:.25rem;font-size:1.25rem;font-weight:600;color:inherit}
:is(${place("cart", "sum")},${place("cart", "group")}){grid-column:1;align-self:end;position:sticky;top:auto;bottom:0;z-index:1}
${on("sum")}>[data-receipt-soft]{padding:0 var(--pad) 1.25rem}
${TOGETHER}{padding-block:0 .75rem}
${TOGETHER}>div:not(:has(label)){display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 1rem}
${TOGETHER}>div:not(:has(label)) p:not([role=alert]){display:none}
${TOGETHER}>div:not(:has(label)) .flex{align-items:center}
${TOGETHER}>div:not(:has(label)) form{margin:0}
${TOGETHER}>div:not(:has(label)) [type=submit]{min-height:2.75rem;padding:0;background:none;font-size:1rem;text-decoration:underline;text-underline-offset:.35em}
${GO}{--o-say:clamp(1.125rem,1.4vw,1.5rem);--o-cost:clamp(1.5rem,2vw,2.25rem)}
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

/** A field the browser filled in by itself keeps the look's colours: the
 *  browser's own pale blue waits for a change that never comes. */
const FILLED = `
${ROOT} [data-dressed] :is(input,textarea):autofill{transition:background-color 0s 99999s,color 0s 99999s}
`;

export const ORDERS_CSS = `${FIT_CSS}${PROMO_CSS}
${ROOT} [data-dressed]{--bar:4.25rem;--side:4.25rem;--pad:1rem;--out:var(--pad);padding:0;color:var(--bk-ink);background:var(--o-panel)}
${ROOT} [data-dressed]${READS_RTL}{direction:rtl}
${ROOT} [data-dressed] .flex-row-reverse:not(dialog *){flex-direction:row}
${ROOT} [data-dressed] h1{width:100%;color:var(--o-title);font-weight:900;line-height:var(--line,1)}
@media (min-width:1024px){${ROOT} [data-dressed]{--bar:5.25rem;--side:clamp(4.25rem,5.6vw,6rem);--pad:clamp(1.5rem,2.1vw,2.25rem)}}
${TILES}${GLIDE}${MONEY}${BAR}${FILLED}${FORM}${EMPTY}${THANKS}${ROOM}${TRACK}${FOUND}${PHONE}${COMPUTER}${ANSWER}`.replace(/\n/g, "");
