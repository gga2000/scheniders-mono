// The boxes look's cart, checkout, thank-you page and tracker. What the
// shopper picks is a tower of shoe boxes, and it becomes one parcel: its label
// is where the address is written, the paper that says thanks, and the foot of
// the pile that grows with every step the order takes.

import { on, page, ROOT } from "../order-parts";
import { ORDERS_CSS } from "../orders.css";
import { lead } from "../title-face";
import { ANSWERS_CSS } from "./answers.css";
import { FRAME } from "./cardboard";
import { CART_CSS } from "./cart.css";
import { EMPTY_CSS } from "./empty.css";
import { FORM_CSS } from "./form.css";
import { CUT } from "./order-box";
import { BoxesStyle } from "./skin";
import { TRACKER_CSS } from "./tracker.css";

/** `--gap` is the room left beside a box, `--in` the card around its label;
 *  `--edge` is where the label starts, `--pad` where its words do. */
const BASE = `
${ROOT}{--tower:min(100vw - 1rem,36rem);--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(23rem,31vw,38rem);--o-panel:var(--bk-surface);--o-title:var(--bk-ink);--o-tile-a:transparent;--o-tile-b:transparent;--o-field:color-mix(in srgb,var(--bk-surface) 52%,var(--bk-surface-alt));--o-side:var(--bk-accent);--o-on-side:var(--bk-ink-on-accent)}
${ROOT} [data-dressed]{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--line:${lead(1.1)};--mark:5.25rem;--lid:1.75rem;--in:.75rem;--proud:.3125rem;--gap:.625rem;--edge:calc(var(--gap) + var(--proud) + var(--in));${FRAME}}
${ROOT} [data-dressed] h1{font-weight:800}
${page("cart")}{--o-panel:transparent}
${ROOT} [data-dressed]:not([data-dressed=empty]) ${CUT}{object-fit:contain;object-position:50% 100%;mask-image:linear-gradient(to top,transparent,#000 3%)}
@media (min-width:1024px){
${ROOT}{--o-top:4.5rem;--o-bar:5.25rem;--o-under:27.5rem}
${ROOT} [data-dressed]{--lid:clamp(2.25rem,5svh,4rem);--in:.75rem;--gap:1.25rem;--floor:1.5rem}
}
`;

const CSS = `${ORDERS_CSS}${BASE}${CART_CSS}${FORM_CSS}${EMPTY_CSS}${ANSWERS_CSS}${TRACKER_CSS}`.replace(/\n/g, "");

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
