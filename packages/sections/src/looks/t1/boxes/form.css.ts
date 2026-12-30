// The boxes look's order form: one parcel. What was picked stands on its lid,
// the page's title is printed on the lid, and the label under it is the address
// label that the shopper fills in. On a computer the label has a second part,
// the list of what is in the parcel.

import { HIDE, holds, on, page, place, ROOT } from "../order-parts";
import { digit } from "../title-face";
import { box, PAPER, ROOM_NARROW, ROOM_WIDE } from "./cardboard";
import { onLid, OVER, RULED } from "./order-box";
import { STANDING } from "./standing.css";

const PAGE = page("form");
const MAIN = `${PAGE}>main`;
const FORM = on("form");
const ORDER = on("order");
const TITLE = `${FORM} [data-checkout-style=soft]>div:first-child`;
const GOODS = `${ORDER}>div>[data-packed]`;
const BILL = `${ORDER}>div>div.divide-dashed`;
const SUMS = `${BILL}>div:nth-child(2)`;
const LINE = `${ORDER} li>div:first-child`;
/** What the shopper writes, one ruled line of the label each. */
const WRITTEN = `${FORM} form>:is(label.block,[data-testid=referral-field],div:has(>label.block),div:has(>div>input[type=number]))`;
/** The order's part and what it stands in, which share the page's own rows. */
const SHARED = `:is(${place("form", "order")},${place("form", "order")}>.schn-section,${ORDER},${ORDER}>div)`;

const NUMBERS = [1, 2, 3, 4];
/** How much of the row one of `n` photos fills: neighbours share their empty
 *  margins (see STANDING). */
const share = (n: number) => n - 0.12 * (n - 1);

const LABEL = `
${PAGE}{--o-panel:transparent;--rule:var(--bk-ink);--tint:color-mix(in srgb,var(--bk-surface) 42%,var(--bk-surface-alt));--write:1.25rem;--o-inset:var(--out)}
${MAIN}{--face:var(--bk-primary);--say:var(--bk-on-primary);position:relative;isolation:isolate;display:grid}
${MAIN}::before,${MAIN}::after{content:"";z-index:-1}
${MAIN}::before{--lid:var(--deep);--proud:.375rem;${box()}}
${MAIN}::after{${PAPER}}
${WRITTEN}{margin:0 calc(var(--out) * -1)!important;border-radius:0;background:none;box-shadow:${RULED}}
${WRITTEN}:focus-within{background:var(--tint)}
${WRITTEN}:has([aria-invalid=true]){box-shadow:inset 0 -4px 0 var(--bk-danger)}
${FORM} form :is(input,textarea,label>div.flex>span){font-size:var(--write)}
${TITLE}{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;height:var(--deep)}
${TITLE} h1{color:var(--say)}
${ORDER}>div>:is(div:first-child,p),${BILL}>div:last-child{${HIDE}}
`;

/** The rows of the page: whatever stands before the form, the room for the
 *  goods, the lid, and `label` rows for the label. The box and its paper are
 *  drawn over the same rows, so nothing has to know how tall the label is. */
const at = (n: number) => `${ROOT}>main:has(>div:nth-child(${n})>.schn-section>[data-dressed=form])`;
const rows = (label: number, [first, last]: [number, number], floor = "") =>
  NUMBERS.map((n) => {
    const end = n + 2 + label;
    return `
${at(n)}{grid-template-rows:${n > 1 ? `repeat(${n - 1},auto) ` : ""}minmax(var(--least),1fr) var(--deep) repeat(${label},auto)${floor}}
${at(n)}::before{grid-area:${n + 1}/${first}/${end}/${last}}
${at(n)}::after{grid-area:${n + 2}/${first}/${end}/${last}}
${at(n)}>div:is(${holds("order")}){grid-row:${n}/span 3}
${at(n)}>div:is(${holds("form")}){grid-row:${n + 1}/span ${label + 1}}`;
  }).join("");

const PHONE = `
@media (max-width:1023px){
${PAGE}{--in:.75rem;--proud:.375rem;--gap:.5rem;--edge:calc(var(--gap) + var(--proud) + var(--in));--deep:4rem;--least:.75rem;--title:2.25rem;--room:100vw - 3.75rem}
${on("form", "order")}{--in:inherit;--proud:inherit;--gap:inherit;--edge:inherit;--out:.75rem;--pad:calc(var(--edge) + var(--out))}
${NUMBERS.map((n) => `${PAGE}:has([data-packed="${n}"]){--least:min(clamp(6.5rem,18svh,10.5rem),(100vw - 1rem) / ${share(n)} * .72)}`).join("\n")}
${MAIN}{grid-template-columns:minmax(0,1fr);margin-top:-3.5rem;padding-top:3.5rem;padding-bottom:1.25rem;min-height:calc(100svh - var(--t1-promo,0px) + 1.25rem);${ROOM_NARROW}}
${MAIN}>div{grid-column:1/-1;min-width:0}
${rows(2, [1, 2])}
${MAIN}::before{margin:0 var(--gap)}
${MAIN}::after{margin:var(--in) var(--edge) calc(var(--o-bar) + var(--in))}
${SHARED}{display:grid;grid-template:subgrid/minmax(0,1fr)}
:is(${place("form", "order")}>.schn-section,${ORDER},${ORDER}>div){grid-row:1/-1}
${GOODS}{grid-row:1;margin:0 calc(var(--gap) + .5rem)}
${ORDER} ul{${HIDE}}
${BILL}{grid-row:3;margin:0;padding-top:var(--in)}
${SUMS}{display:grid;grid-template-columns:minmax(max-content,1fr) minmax(min-content,1fr);margin:0 var(--edge)}
${SUMS}>*{box-shadow:${RULED}}
${SUMS}>p{grid-column:1/-1;margin:0;padding:.5rem var(--out) .625rem;font-size:.875rem;line-height:1.5}
${SUMS}>.justify-between{flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:0;padding:.5rem var(--out) .625rem}
${SUMS}>.justify-between:nth-of-type(even){border-inline-start:2px solid var(--rule)!important}
${SUMS}>.justify-between:nth-of-type(odd):last-child{grid-column:1/-1}
${SUMS}>.justify-between>span{font-size:.875rem;line-height:1.5}
${SUMS}>.justify-between>span:last-child{font-family:var(--bk-font-display);font-size:min(var(--write),4.6vw);font-weight:800}
${SUMS}>.justify-between:nth-of-type(even)>span:last-child{white-space:normal}
:is(${place("form", "form")},${place("form", "form")}>.schn-section,${FORM}){display:grid;grid-template:subgrid/minmax(0,1fr)}
:is(${place("form", "form")}>.schn-section,${FORM}){grid-row:1/-1}
${FORM}>div{grid-row:3}
${FORM}>div{grid-template-rows:repeat(24,auto) minmax(calc(var(--in) + .25rem),1fr) auto}
${TITLE}{position:absolute;inset:0 0 auto;margin:0!important;padding:0 var(--pad)}
${onLid(`${TITLE} h1`, "var(--title)", "var(--room)")}
}
@media (min-width:640px) and (max-width:1023px){
${PAGE}{--gap:max(1rem,calc(50vw - 21rem));--deep:5.5rem;--title:3rem;--room:34rem;--write:1.5rem}
${on("form", "order")}{--out:1.25rem}
${NUMBERS.map((n) => `${PAGE}:has([data-packed="${n}"]){--least:min(clamp(6.5rem,24svh,15rem),40rem / ${share(n)} * .72)}`).join("\n")}
}
`;

const COMPUTER = `
@media (min-width:1024px){
${PAGE}{--in:.875rem;--proud:.375rem;--deep:clamp(3.5rem,12svh - 2.25rem,6rem);--floor:1.25rem;--rim:.625rem;--least:clamp(7rem,19svh,12rem);--wide:min(100vw - 3rem,74rem);--list:clamp(20rem,30vw,27rem)}
${on("form", "order")}{--in:inherit;--proud:inherit;--out:1.25rem;--pad:var(--out)}
${MAIN}{grid-template-columns:minmax(0,1fr) minmax(0,calc(var(--wide) - var(--list))) var(--list) minmax(0,1fr);align-items:stretch;margin-top:-4.5rem;padding-top:4.5rem;min-height:calc(var(--h) + 4.5rem);${ROOM_WIDE}}
${rows(1, [2, 4], " var(--floor)")}
${MAIN}::before{margin-inline:calc(var(--proud) * -1)}
${MAIN}::after{margin:var(--in)}
${SHARED}{display:grid;grid-template:subgrid/subgrid}
${place("form", "order")}{grid-column:2/4}
:is(${place("form", "order")}>.schn-section,${ORDER},${ORDER}>div){position:static;grid-area:1/1/-1/-1}
${place("form", "form")}{grid-column:2/3;position:relative;z-index:1}
:is(${place("form", "form")},${place("form", "form")}>.schn-section,${FORM}){display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr)}
${GOODS}{grid-area:1/1/2/3;padding-top:.5rem}
${FORM}>div{grid-template-columns:minmax(0,1fr) calc(50% - var(--side)) var(--side);margin:0;margin-inline-start:var(--in);margin-bottom:var(--in)}
${TITLE}{margin:0 0 var(--in)!important}
${onLid(`${TITLE} h1`, "calc(var(--deep) * .58)", "50vw")}
${FORM} form>label.block:has(+div>label.block>div){grid-column:1/2;margin-inline-end:0!important}
${FORM} form>label.block+div:has(>label.block>div){grid-column:2/-1;margin-inline-start:0!important;border-inline-start:2px solid var(--rule)}
${FORM} form>div:has(>[type=submit]){grid-area:-2/1/auto/3;bottom:var(--rim);margin:0 calc(var(--out) * -1) var(--rim)!important;margin-inline-start:calc(var(--rim) - var(--out))!important}
${FORM} form>div:has(>[type=submit]):last-child{grid-column:1/-1;margin-inline-end:calc(var(--rim) - var(--out))!important}
${FORM} form>[data-soft-whatsapp]{grid-area:-2/3;bottom:var(--rim);margin:0 0 var(--rim)!important;margin-inline-end:calc(var(--rim) - var(--out))!important}
${BILL}{grid-area:3/2;display:flex;flex-direction:column;justify-content:space-between;margin:var(--in);margin-inline-start:0;padding:1.125rem 1.25rem 0;border-inline-start:2px solid var(--rule)}
${SUMS}{position:sticky;bottom:0;margin:0 -1.25rem;padding:.75rem 1.25rem 1rem;background:var(--bk-surface-alt);box-shadow:${OVER}}
${ORDER} ul{--mark:3.25rem;--name:1.0625rem;grid-template-columns:auto minmax(0,1fr) auto;gap:.75rem 0}
${ORDER} ul:has(>:last-child:nth-child(2)){--mark:4.25rem;--name:1.25rem;gap:1rem 0}
${ORDER} ul:has(>:only-child){--mark:6.5rem;--name:1.5rem}
:is(${ORDER} li,${LINE}){display:grid;grid-template-columns:subgrid;grid-column:1/-1}
${LINE}{grid-template-rows:auto auto minmax(0,1fr);align-items:start}
${LINE}>div:nth-last-child(3){display:none}
:is(${LINE}>div:nth-last-child(2),${ORDER} [data-line-facts]){display:contents}
${ORDER} li p:first-child{grid-area:1/2/2/-1;margin:0;padding:0;font-size:var(--name);line-height:1.45}
${ORDER} [data-variant-rest]{grid-area:2/2;font-size:max(.9375rem,var(--name) * .8);line-height:1.6}
${ORDER} ul:has([data-variant-size]) :is(p:first-child,[data-variant-rest],[data-line-count]){padding-inline-start:.75rem}
${ORDER} [data-variant-size]{grid-area:1/1/4/2;align-self:start;display:grid;place-items:center;min-width:var(--mark);height:var(--mark);padding:0 .375rem;background:var(--bk-ink);color:var(--bk-surface-alt);font-family:var(--bk-font-display);font-size:min(var(--mark) * .56,var(--mark) * .88 / (var(--chars) * ${digit(0.6)}));font-weight:800;line-height:1;direction:ltr}
${ORDER} [data-line-count]{grid-area:3/2;font-size:.9375rem;font-weight:700;line-height:1.5}
${ORDER} :is([data-line-count="1"],[data-variant-sep]){${HIDE}}
${LINE}>span{grid-area:2/3/4/4;padding-inline-start:.75rem;font-size:max(1.25rem,var(--name));line-height:1.35}
}
`;

export const FORM_CSS = `${STANDING}${LABEL}${PHONE}${COMPUTER}`;
