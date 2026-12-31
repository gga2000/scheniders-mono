// The jeweller's table: one piece of velvet that lies still under the pages of
// an order, while the paper and the pieces on it move with the page.

import { ROOT } from "../order-parts";
import { velvet } from "./velvet";

/** The receipt on a computer: a long slip in the middle, and beside it the room
 *  for the pieces, which lie `--lap` over its edge. */
export const SLIP =
  "--slip:clamp(26rem,37.8vw,44rem);--beside:calc((100vw - var(--slip)) / 2);--edge:clamp(2rem,2.8vw,3.25rem);--lap:calc(var(--edge) - .5rem)";

/** The edge of the table: a strip along the foot of a phone's screen for the
 *  one gold button and, beside it, the way to write to the shop. */
export const STRIP = "background:var(--o-strip);box-shadow:0 -1px 0 color-mix(in srgb,var(--o-on-side) 16%,transparent)";
export const STRIP_HIGH = "calc(.5rem + var(--pill) + var(--foot))";

const PARTS = ["cart", "empty", "form", "thanks", "track"];
const TABLE = `${ROOT}:has(>main>div>.schn-section>:is(${PARTS.map((part) => `[data-dressed=${part}]`).join()}))`;

/** The header lies clear on it until the page moves under it. In a shop with a
 *  light ground the cloth is a shade under it, or white paper would melt into
 *  white velvet. */
export const TABLE_CSS = `
${TABLE}{isolation:isolate}
${TABLE}[data-bk-scheme=dark]{--hole:color-mix(in srgb,var(--bk-surface) 52%,#000)}
${TABLE}[data-bk-scheme=light]{--table:color-mix(in srgb,var(--bk-ink) 11%,var(--bk-surface));--veil:color-mix(in srgb,var(--table) 72%,transparent)}
${TABLE}::before{content:"";position:fixed;inset:0 0 auto;z-index:-1;height:100lvh;${velvet("m", "var(--table,var(--bk-surface))")}}
@media (min-width:1024px){${TABLE}::before{${velvet("d", "var(--table,var(--bk-surface))")}}}
@supports (animation-timeline:scroll()){
${TABLE} .t1-head::before{animation:t1-solid linear both;animation-timeline:scroll(root);animation-range:0 1.5rem}
}
`;
