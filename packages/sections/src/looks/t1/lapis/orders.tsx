// The Lapis look's cart, checkout, thank-you page and tracker. What was
// picked lies in sunk places of the same velvet as on the shelves. Whatever
// the shopper writes, and whatever the shop answers, is on one sheet of paper
// that lies on it, the jeweller's receipt: dark ink on a light ground, in a
// shop that is dark everywhere else.

import { ORDERS_CSS } from "../orders.css";
import { ANSWERS_CSS } from "./answers.css";
import { CART_CSS } from "./cart.css";
import { FORM_CSS } from "./form.css";
import { PAPER } from "./paper";
import { LapisStyle } from "./skin";
import { STRIP, STRIP_HIGH, TABLE_CSS } from "./table";
import { TRACKER_CSS } from "./tracker.css";
import { cloth, LIT, SHADE, sweptWide } from "./velvet";
import { lead } from "../title-face";

const ROOT = "[data-store-root]";
const on = (...parts: string[]) => `${ROOT} :is(${parts.map((p) => `[data-dressed=${p}]`).join()})`;
const page = (part: string) => `${ROOT}:has(>main>div>.schn-section>[data-dressed=${part}])`;

const GO = `${on("cart", "sum", "empty", "form", "thanks", "track")} .bg-bk-primary`;
const SIDE = `${on("sum", "form", "thanks", "track")} :is([data-soft-whatsapp],[data-side])`;
/** The cart of somebody whose pieces go into a basket shared with others. */
const PART = `${on("group")} [data-group-part]`;
const FEW = `${on("empty")} [data-empty-pieces]`;
const BESIDE_FEW = `${on("empty")}>div:has(>[data-empty-pieces])`;

/** `--pill` is the gold button's height, `--foot` the room under it. */
const BASE = `
${LIT}
${ROOT}{${SHADE};--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(23rem,33vw,44rem);--o-panel:transparent;--o-title:var(--bk-primary-display,var(--bk-primary));--o-tile-a:transparent;--o-tile-b:transparent;--o-field:var(--bk-surface-alt);--o-strip:var(--bk-surface);--o-side:color-mix(in srgb,var(--bk-ink) 16%,var(--bk-surface));--o-on-side:var(--bk-ink);--o-face:var(--bk-font-display);${PAPER}}
${ROOT} [data-dressed]{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-r:var(--bk-radius-input);--line:${lead(1.22)};--rib:.5rem;--deep:.4375rem;--pill:3.25rem;--foot:calc(.5rem + env(safe-area-inset-bottom,0px))}
${on("cart", "sum", "group", "form", "order", "thanks", "track")}{--bk-font-display:var(--bk-font-body)}
${ROOT} [data-dressed]:lang(en){--line:${lead(1)}}
${ROOT} [data-dressed] :is(h1,h2),${on("track")} :is(form>p,[data-track-says]>p:first-child){font-family:var(--o-face)}
${on("empty")} h1 .fit>span>span{text-shadow:${sweptWide(.0425)}}
`;

/** One rounded gold button, and beside it the way to write to the shop. */
const BAR = `
${GO}{--o-say:1.0625rem;--o-cost:1.375rem;min-height:var(--pill);padding:0 1.125rem;border-radius:var(--t1-r)}
${GO}>span>span:first-child{line-height:1.15}
${GO}:hover{background:color-mix(in srgb,var(--t1-go) 88%,#fff)}
${GO}:focus-visible{outline:3px solid var(--o-on-side);outline-offset:3px}
${GO}>span>span:first-child>:nth-child(-n+2){font-weight:700}
${SIDE}{width:var(--pill);min-height:var(--pill);padding:0;border-radius:var(--t1-r)}
${SIDE}:focus-visible{outline:3px solid var(--o-on-side);outline-offset:3px}
${on("sum")}>div:last-child{gap:.5rem;padding:.5rem .75rem var(--foot);${STRIP}}
${PART} a{min-height:var(--pill);font-size:1.0625rem;font-weight:700}
${PART} [data-group-faces]>[style]{border-color:var(--bk-surface)}
${on("empty")}>div>.bg-bk-primary{position:sticky;bottom:var(--foot);z-index:20;width:auto;margin:.5rem .75rem var(--foot);--bk-font-display:var(--bk-font-body)}
${BESIDE_FEW}>.bg-bk-primary{bottom:var(--foot)}
${on("empty")}>div::after{content:"";order:1;position:sticky;bottom:0;z-index:19;height:${STRIP_HIGH};margin-top:calc(${STRIP_HIGH} * -1);${STRIP}}
`;

const PHONE = `
@media (max-width:1023px){
${page("empty")}>main{${cloth("m", "72svh", { start: "3.5rem" })}}
${page("empty")}>main{display:block}
}
`;

const COMPUTER = `
@media (min-width:1024px){
${ROOT}{--o-top:4.5rem;--o-bar:5.25rem}
${ROOT} [data-dressed]{--rib:clamp(.75rem,1.05vw,1.5rem);--deep:clamp(.5rem,.95vw,1.375rem);--pill:clamp(3.5rem,4.2vw,5rem);--foot:clamp(1.25rem,3svh,2.5rem);--bar:calc(var(--pill) + var(--foot))}
${on("empty")}{${cloth("d", "var(--h)", { start: "4rem" })}}
${on("sum")}>div:last-child{padding:0 var(--pad) 1.25rem;background:none;box-shadow:none}
${GO}{--o-say:clamp(1.0625rem,1.3vw,1.625rem);--o-cost:clamp(1.375rem,1.7vw,2.125rem)}
${on("form", "track")} :is([data-soft-whatsapp],[data-side]){background:var(--o-field);color:var(--bk-ink)}
${on("empty")}>div::after{content:none}
${on("empty")}>div>.bg-bk-primary{width:calc(var(--o-panel-w) - var(--pad) * 2);margin:0 var(--pad) var(--foot)}
${FEW}{gap:var(--rib);padding:.5rem 0 var(--rib);padding-inline-end:var(--rib);grid-auto-rows:minmax(calc((var(--h) - .5rem - var(--rib) * 2 - var(--t1-promo,0px)) / 2),auto)}
${FEW}>.t1l-well:nth-child(n){grid-column:auto}
${FEW} .t1l-well-photo:nth-child(n){aspect-ratio:auto;min-height:9rem}
${FEW}>.t1l-well:only-child{grid-column:1/-1;flex-direction:row}
${FEW}>:only-child .t1l-well-photo:nth-child(n){flex:0 0 58%}
${FEW}>:only-child .t1l-well-words{flex:1;align-self:end}
${FEW}>:only-child .t1l-well-name{font-size:clamp(1.25rem,1.9vw,2.5rem);font-weight:600}
${FEW}>:only-child .t1l-well-price{font-size:clamp(1.5rem,2.4vw,3rem)}
}
@media (min-width:1024px) and (max-width:1199px){
${GO}{--o-cost:1.1875rem;padding-inline:.875rem}
}
`;

/** A few of the shop's pieces beside an empty cart, in places of their own. */
const NONE = `
${FEW}{--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);gap:var(--rib);padding:0 var(--rib) var(--rib)}
@media (max-width:1023px){
${FEW} .t1l-well-name{font-size:.9375rem;font-weight:500}
${FEW} .t1l-well-price{font-size:min(1.25rem,(50vw - 6.25rem) / (var(--chars) * .58 + 1.25))}
}
`;

const CSS = `${ORDERS_CSS}${BASE}${TABLE_CSS}${BAR}${CART_CSS}${FORM_CSS}${ANSWERS_CSS}${TRACKER_CSS}${NONE}${PHONE}${COMPUTER}`.replace(/\n/g, "");

export function LapisOrders({ cards }: { cards?: boolean }) {
  return (
    <>
      {cards && <LapisStyle />}
      <style href="bk-t1_lapis-orders" precedence="bk-sections">
        {CSS}
      </style>
    </>
  );
}
