// The Lapis look's cart, checkout, thank-you page and tracker. What was
// picked lies on the same velvet as in the shop's opening. Whatever the
// shopper writes, and whatever the shop answers, is on one sheet of paper that
// lies on it, the jeweller's receipt: dark ink on a light ground, in a shop
// that is dark everywhere else. What the shop says large lies under its lens.

import { on, ROOT } from "../order-parts";
import { ORDERS_CSS } from "../orders.css";
import { ANSWERS_CSS } from "./answers.css";
import { CART_CSS } from "./cart.css";
import { EMPTY_CSS } from "./empty.css";
import { FORM_CSS } from "./form.css";
import { PAPER } from "./paper";
import { LapisStyle } from "./skin";
import { STRIP, TABLE_CSS } from "./table";
import { TRACKER_CSS } from "./tracker.css";
import { LIT, SHADE } from "./velvet";
import { lead } from "../title-face";

const GO = `${on("cart", "sum", "empty", "form", "thanks", "track")} .bg-bk-primary`;
const SIDE = `${on("sum", "form", "thanks", "track")} :is([data-soft-whatsapp],[data-side])`;
/** The cart of somebody whose pieces go into a basket shared with others. */
const PART = `${on("group")} [data-group-part]`;

/** `--pill` is the gold button's height, `--foot` the room under it. */
const BASE = `
${LIT}
${ROOT}{${SHADE};--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(23rem,33vw,44rem);--o-panel:transparent;--o-title:var(--bk-primary-display,var(--bk-primary));--o-tile-a:transparent;--o-tile-b:transparent;--o-field:var(--bk-surface-alt);--o-strip:var(--bk-surface);--o-side:color-mix(in srgb,var(--bk-ink) 16%,var(--bk-surface));--o-on-side:var(--bk-ink);--o-face:var(--bk-font-display);${PAPER}}
${ROOT} [data-dressed]{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-r:var(--bk-radius-input);--line:${lead(1.22)};--rib:.5rem;--deep:.4375rem;--pill:3.25rem;--foot:calc(.5rem + env(safe-area-inset-bottom,0px))}
${on("cart", "sum", "group", "empty", "form", "order", "thanks", "track")}{--bk-font-display:var(--bk-font-body)}
${ROOT} [data-dressed]:lang(en){--line:${lead(1)}}
${ROOT} [data-dressed] :is(h1,h2),${on("track")} :is(form>p,[data-track-says]>p:first-child){font-family:var(--o-face)}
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
`;

const COMPUTER = `
@media (min-width:1024px){
${ROOT}{--o-top:4.5rem;--o-bar:5.25rem}
${ROOT} [data-dressed]{--rib:clamp(.75rem,1.05vw,1.5rem);--deep:clamp(.5rem,.95vw,1.375rem);--pill:clamp(3.5rem,4.2vw,5rem);--foot:clamp(1.25rem,3svh,2.5rem);--bar:calc(var(--pill) + var(--foot))}
${on("sum")}>div:last-child{padding:0 var(--pad) 1.25rem;background:none;box-shadow:none}
${GO}{--o-say:clamp(1.0625rem,1.3vw,1.625rem);--o-cost:clamp(1.375rem,1.7vw,2.125rem)}
${on("form", "track")} :is([data-soft-whatsapp],[data-side]){background:var(--o-field);color:var(--bk-ink)}
}
@media (min-width:1024px) and (max-width:1199px){
${GO}{--o-cost:1.1875rem;padding-inline:.875rem}
}
`;

const CSS = `${ORDERS_CSS}${BASE}${TABLE_CSS}${BAR}${CART_CSS}${FORM_CSS}${ANSWERS_CSS}${TRACKER_CSS}${EMPTY_CSS}${COMPUTER}`.replace(/\n/g, "");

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
