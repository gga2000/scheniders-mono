// The Lapis look's order form is the receipt of its cart, filled in by the
// shopper: the same slip of paper in the same place, and what was picked still
// lies at its sides. On a phone the slip is as wide as the screen and the
// pieces lie over its torn edge. Down the paper follow the title, the lines to
// write on, the goods with their prices, and the one button with the total.

import { HIDE, holds, on, oneLine, page, place, ROOT } from "../order-parts";
import { laid } from "./order-jewels";
import { ON_PAPER, onSheet, SHEET } from "./paper";
import { SLIP, STRIP, STRIP_HIGH } from "./table";
import { GOLD } from "./velvet";

const PAGE = page("form");
const MAIN = `${PAGE}>main`;
const FORM = on("form");
const ORDER = on("order");
const PARTS = `${FORM}>div`;
const TITLE = `${FORM} [data-checkout-style=soft]>div:first-child`;
/** The shop's promise to call before it sends. */
const CALL = `${PARTS}>div:first-child:not([data-checkout-style])`;
const SEND = `${FORM} form>div:has(>[type=submit])`;
const CHAT = `${FORM} form>[data-soft-whatsapp]`;
/** A part of the form that holds a line to write on and what belongs to it. */
const HOLDER = `${FORM} form>:is(div:has(>label.block),[data-checkout-delivery-when])`;
/** One line: its name, the space to write in, what is wrong with it. */
const FIELD = `${FORM} form :is(label.block,[data-testid=referral-field])`;
const SPACE = `${FIELD}>:is(input,textarea,div.flex)`;
/** What the shop understood the address as. */
const PLACE = `${FORM} [data-address]>div`;
/** The points a shopper can pay with: what they have, how many to use. */
const POINTS = `${FORM} form>div:has(>div>input[type=number])`;
/** The shop's own word, and the points this order brings. */
const LINES = `${FORM} form>p[class*=flex]:not([data-testid=welcome-back])`;
/** What the shop answers when an order did not get through. */
const NEWS = `${FORM} form>:is([role=alert],p[role=status]:not([data-sorry-credit]),p:not([class*=flex]))`;
const PIECES = `${ORDER}>div>[data-packed]`;
/** The page of an order with exactly `n` pieces to show. */
const having = (n: number) => `${PAGE}:has([data-packed="${n}"])`;
const BILL = `${ORDER}>div>div.divide-dashed`;
const SUMS = `${BILL}>div:nth-child(2)`;
const LINE = `${ORDER} li>div:first-child`;
const WORDS = `${LINE}>div:nth-last-child(2)`;

/** The page's rows: what stands before the form, the room over the paper, the
 *  parts of the form, the bill, the velvet under the paper on a phone, the
 *  button. The two sections share them, and the paper is drawn over as many as
 *  `--sheet` says, so nothing has to know how long it is. */
const at = (n: number) => `${ROOT}>main:has(>div:nth-child(${n})>.schn-section>[data-dressed=form])`;
const ROWS = [1, 2, 3, 4]
  .map(
    (n) => `
${at(n)}{grid-template-rows:${n > 1 ? `repeat(${n - 1},auto) ` : ""}var(--rows)}
${at(n)}::before{grid-row:${n + 1}/span var(--sheet)}
${at(n)}>div:is(${holds("order")}){grid-row:${n}/span 26}
${at(n)}>div:is(${holds("form")}){grid-row:${n + 1}/span 27}`,
  )
  .join("");
const shared = (part: string, inside: string) => `
:is(${place("form", part)},${place("form", part)}>.schn-section,${inside}){display:grid;grid-template:subgrid/minmax(0,1fr)}
:is(${place("form", part)}>.schn-section,${inside}){grid-row:1/-1}`;

/** `--told` is the size of the paper's own words, `--write` of the shopper's. */
const PRINTED = `
${PAGE}{--o-panel:transparent;--jewel:0rem}
${MAIN}{display:grid;overflow-x:clip}
${MAIN}::before{content:"";grid-column:2;z-index:-1;${SHEET}}
${MAIN}>div{grid-column:1/-1;min-width:0}
${ROWS}
${shared("order", `${ORDER},${ORDER}>div`)}
${shared("form", FORM)}
${place("form", "order")}{grid-column:2;content-visibility:visible}
${place("form", "form")}{position:relative;z-index:1;content-visibility:visible}
:is(${FORM},${ORDER}){${ON_PAPER}}
${ORDER}>div>:is(div:first-child,p),${BILL}>div:last-child{${HIDE}}
${laid(`${PIECES}>span`)}
${PIECES}{grid-column:1;pointer-events:none}
${PARTS}{grid-row:1/-1;grid-template:subgrid/fit-content(var(--names,7.5rem)) minmax(0,1fr) auto}
${PARTS}::after{content:"";grid-area:-2/1/auto/-1;align-self:end;position:sticky;bottom:0;z-index:19;margin-inline:calc(var(--pad) * -1)}
${TITLE}{align-items:flex-start;margin:0!important}
${HOLDER},${FIELD}{grid-column:1/-1;display:grid;grid-template-columns:subgrid;background:none;box-shadow:none}
${HOLDER}>*,${FIELD}>*{grid-column:2/-1;min-width:0}
${HOLDER}>label.block{grid-column:1/-1}
${FORM} form>[data-testid=referral-field]>label.block:first-child{grid-column:1;display:block}
${HOLDER}>span:first-child,${FIELD}>:is(span,label):first-child,${FORM} fieldset>legend{grid-column:1;margin:0;padding:.75rem 0 0;padding-inline-end:var(--apart);color:inherit;font-size:var(--told);font-weight:500;line-height:1.5}
${FIELD}:focus-within{outline:none}
${SPACE}{min-height:3rem;border-radius:var(--t1-r) var(--t1-r) 0 0;background:var(--o-field);box-shadow:inset 0 -2px 0 var(--bk-ink)}
${SPACE},${SPACE}>:is(span,input){padding-block:.5rem .625rem}
${FIELD}>div.flex:nth-child(n){padding:0}
${SPACE}:focus-within{outline:3px solid var(--bk-ink);outline-offset:-3px}
:is(${FIELD},${HOLDER}):has([aria-invalid=true]){box-shadow:none}
:is(${FIELD},${HOLDER}):has([aria-invalid=true]) :is(${SPACE}){box-shadow:inset 0 -4px 0 var(--bk-danger)}
${FORM} form :is(label,div)>[role=alert]:nth-child(n){padding:.375rem 0 .25rem}
${PLACE}:nth-child(n){padding:.625rem 0 .25rem}
${PLACE}>div:first-child{align-items:baseline;gap:.75rem}
${PLACE} .material-symbols-outlined{display:none}
${PLACE} .text-xl{font-size:var(--write);font-weight:700;line-height:1.5}
${PLACE} :is(select,.rounded-bk-pill,.rounded-bk-input){background-color:var(--o-field)}
${POINTS}{display:grid;grid-template-columns:subgrid;align-items:center;background:none}
${POINTS}>div{display:contents}
${POINTS}>div>span:first-child{grid-column:1;grid-row:1;padding-inline-end:var(--apart);font-size:var(--told);font-weight:500;line-height:1.5}
${POINTS}>div>span:first-child>:first-child{display:none}
${POINTS} input{grid-area:1/2/auto/-1;width:100%;min-height:3rem;padding-block:.5rem .625rem;border-radius:var(--t1-r) var(--t1-r) 0 0;background:var(--o-field);box-shadow:inset 0 -2px 0 var(--bk-ink)}
${POINTS}>div>button{grid-area:1/2/auto/-1;justify-self:end;z-index:1;margin-inline-end:.75rem;font-size:var(--told)}
${POINTS}>div>input+span{grid-area:2/2/auto/-1;padding:.375rem 0 0;font-size:calc(var(--told) * .95)}
${FORM} form>ul{grid-column:2/-1;margin-inline:0}
${FORM} form>ul>li{border-radius:var(--t1-r);background:var(--o-field);font-size:.875rem}
${FORM} [data-delivery-chips]{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;padding:0;overflow:visible}
${FORM} [data-delivery-chip]{padding-inline:var(--o-inset,.75rem)}
${FORM} form :is(input,textarea,label>div.flex>span){font-size:var(--write)}
${FORM} fieldset{display:contents}
${FORM} fieldset>legend{position:static;width:auto;height:auto;overflow:visible;clip-path:none}
${FORM} fieldset>:is(legend,div){order:1}
${FORM} fieldset>div{grid-column:2/-1;margin-top:.75rem}
${FORM} fieldset>div>span:nth-child(2),${CALL} p:nth-child(n){font-size:var(--told)}
${CALL} p+p:nth-child(n){font-size:calc(var(--told) * .95)}
${FORM} fieldset>div>span:first-child{display:none}
${LINES}{grid-column:2/-1;font-size:var(--told);margin-top:.5rem!important}
${LINES}>:first-child{display:none}
${NEWS}:nth-child(n){grid-column:1/-1;margin:.75rem 0 0!important;padding:.625rem .75rem;border-radius:var(--t1-r);font-size:var(--told)}
${CALL}{display:grid;grid-template-columns:subgrid;gap:0;padding:0}
${CALL}>span{display:none}
${CALL}>div{grid-column:2/-1}
${SEND}:nth-child(n),${CHAT}:nth-child(n){align-self:end}
${BILL}{grid-area:-2/1;margin:1rem var(--edge) 0;padding:1.125rem 0 1.25rem;background:linear-gradient(var(--print) 0 0) 0 0/100% 2px no-repeat}
${ORDER} ul{display:grid;gap:.375rem}
${ORDER} li{display:block}
${LINE}{grid-template-columns:minmax(0,1fr) auto;gap:0 1rem;align-items:baseline}
${LINE}>div:nth-last-child(3){display:none}
${WORDS}{display:block}
${WORDS}>p:nth-child(n){display:inline;color:inherit;font-size:var(--told);line-height:2}
${WORDS}>p+p{margin-inline-start:.625rem}
${LINE} [data-variant-size]{display:inline-grid;place-items:center;min-width:1.875rem;height:1.875rem;margin-inline:.25rem;padding:.1875rem;border-radius:2rem;background:linear-gradient(var(--paper) 0 0) content-box,${GOLD};box-shadow:0 1px 1px color-mix(in srgb,var(--print) 40%,transparent);font-size:.8125rem;font-weight:700;line-height:1;vertical-align:middle;direction:ltr}
:is(${LINE} [data-line-count="1"],${LINE} [data-line-count="1"]+[data-variant-sep],${LINE} [data-variant-sep]:has(+[data-variant-size])){display:none}
${LINE}>span:last-child{font-size:calc(var(--told) * 1.2);font-weight:700}
${SUMS}{margin-top:.625rem}
${SUMS} .justify-between{flex-wrap:wrap;gap:0 .75rem;padding-block:.125rem}
${SUMS} .justify-between>span:nth-child(n){font-size:var(--told)}
${SUMS} .justify-between>span:last-child{margin-inline-start:auto;white-space:nowrap}
`;

const PHONE = `
@media (max-width:1023px){
${PAGE}{--rows:auto repeat(24,auto) auto minmax(1.25rem,1fr) auto;--sheet:25;--rim:.75rem;--edge:1rem;--apart:min(1rem,3.4vw);--told:.9375rem;--write:clamp(1rem,4.6vw,1.125rem);--inset:min(.75rem,2.9vw)}
${having(1)}{--jewel:min(52vw,16rem)}
${having(2)}{--jewel:min(36vw,11rem)}
${having(3)}{--jewel:min(30vw,10rem)}
${having(4)}{--jewel:min(23.5vw,8rem)}
${MAIN}{grid-template-columns:var(--rim) minmax(0,1fr) var(--rim);padding-top:.5rem}
${FORM}{--pad:calc(var(--rim) + var(--edge));--o-inset:var(--inset)}
${PIECES}{grid-row:1;display:flex;justify-content:center;height:var(--jewel);margin-bottom:calc(var(--jewel) * -.5)}
${PIECES}>span{position:relative;flex:none;width:var(--jewel);height:var(--jewel)}
${TITLE}{padding-top:calc(var(--jewel) * .5 + .5rem)}
${oneLine(`${TITLE} h1`, "2.25rem", "100vw - (var(--rim) + var(--edge)) * 2")}
${having(1)} [data-packed]{justify-content:flex-end}
${having(1)} [data-checkout-style=soft]>div:first-child{justify-content:flex-end;min-height:calc(var(--jewel) * .5 + .5rem);padding-top:1rem}
${having(1)} [data-checkout-style=soft] h1 *{white-space:inherit}
${having(1)} [data-checkout-style=soft] h1{max-width:calc(100vw - (var(--rim) + var(--edge)) * 2 - var(--jewel) * .86);white-space:normal;text-wrap:balance}
${having(1)} [data-checkout-style=soft] h1>span{font-size:min(2.5rem,(100vw - 4rem - var(--jewel) * .86) / ((var(--longest) / 2 + .5) * .54))}
${PARTS}::after{height:${STRIP_HIGH};${STRIP}}
${NEWS}:nth-child(n){bottom:calc(${STRIP_HIGH} + .5rem)}
${SEND},${CHAT}:nth-child(n){bottom:var(--foot);margin:.5rem calc(var(--rim) - var(--pad)) var(--foot)!important}
${SEND}{grid-area:-2/1/auto/3;margin-inline-end:.5rem!important}
${CHAT}:nth-child(n){grid-area:-2/3;margin-inline-start:0!important}
${SEND}:last-child{grid-column:1/-1;margin-inline-end:calc(var(--rim) - var(--pad))!important}
}
`;

/** A phone number in English needs the room its label would take. */
const SMALL = `
@media (max-width:21.5rem){
${FORM}:lang(en){--names:4.75rem}
}
`;

/** On a tablet the slip is no wider than one reads a line in one go. */
const TABLET = `
@media (min-width:640px) and (max-width:1023px){
${PAGE}{--rim:max(1.25rem,50vw - 19rem);--edge:1.75rem}
}
`;

const COMPUTER = `
@media (min-width:1024px){
${PAGE}{${SLIP};--fall:.875rem;--rows:minmax(1rem,1fr) repeat(24,auto) auto auto auto minmax(clamp(1rem,3svh,2.5rem),1fr);--sheet:27;--lap:calc(var(--edge) - .75rem);--apart:1.25rem;--names:10rem;--told:clamp(1rem,1.1vw,1.25rem);--write:clamp(1.125rem,1.32vw,1.5rem)}
${onSheet("form")}
${MAIN}{grid-template-columns:minmax(0,1fr) var(--slip) minmax(0,1fr);align-items:stretch;min-height:var(--h)}
${place("form", "form")}{grid-column:2}
${FORM}{--pad:var(--edge)}
${PIECES}{grid-row:1/-1;position:relative}
${[
  [[0.08, 0.84]],
  [[0.03, 0.62], [0.33, 0.62]],
  [[0.03, 0.44], [0.17, 0.62], [0.49, 0.44]],
  [[0.02, 0.46], [0.08, 0.44], [0.49, 0.46], [0.54, 0.44]],
].map((all, n) => all.map(([at, tall], i) => `${ORDER}>div>[data-packed="${n + 1}"]>:nth-child(${i + 1}){--at:${at};--tall:${tall}}`).join("")).join("\n")}
${having(1)}{--beside:calc((100vw - var(--slip)) * .74)}
${having(1)}>main{grid-template-columns:minmax(0,.35fr) var(--slip) minmax(0,1fr)}
${PIECES}>span{--w:min((var(--beside) + var(--lap) - .75rem) / (1 - var(--bare)),var(--h) * var(--tall));position:absolute;top:calc(var(--h) * var(--at));inset-inline:auto calc(100% - var(--lap) - var(--w) * var(--bare));width:var(--w);height:var(--w)}
${PIECES}>span:nth-child(even),${PIECES}>span:only-child{inset-inline:calc(100% - var(--lap) - var(--w) * var(--bare)) auto}
${TITLE}{padding-top:1.75rem}
${oneLine(`${TITLE} h1`, "clamp(2.5rem,3.05vw,3.75rem)", "var(--slip) - var(--edge) * 2")}
${PARTS}::after{height:calc(var(--pill) + 2.25rem);border-radius:0 0 .25rem .25rem;background:linear-gradient(transparent,var(--paper) 1rem)}
${NEWS}:nth-child(n){bottom:calc(var(--pill) + 2rem)}
${SEND},${CHAT}:nth-child(n){bottom:1.25rem;margin:0 0 1.25rem!important}
${SEND}{grid-area:-2/1/auto/3;margin-inline-end:.5rem!important}
${SEND}:last-child{grid-column:1/-1;margin-inline-end:0!important}
${CHAT}:nth-child(n){grid-area:-2/3}
}
@media (min-width:1024px) and (max-height:50rem){
${PAGE}{--told:1rem;--write:1.125rem}
${MAIN}{padding:0}
${TITLE}{padding-top:1.125rem}
${FORM} form>*{margin-top:.375rem!important}
${BILL}{margin-top:.75rem;padding-block:.75rem 1rem}
${ORDER} ul{gap:.125rem}
}
`;

export const FORM_CSS = `${PRINTED}${PHONE}${SMALL}${TABLET}${COMPUTER}`;
