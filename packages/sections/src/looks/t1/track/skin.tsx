// =====================================================================
// The sport shop's stylesheets
// =====================================================================
// A football goal before a wall in hard sun, white cord, and white paint on the
// ground. The brand kit carries the colours, so a merchant's own palette
// repaints the wall, the words and the buttons; steel stays white. The sun
// comes from the upper left in every photo and every shadow, in every
// language.
//
// `TrackStyle` dresses the look's own pieces and nothing else, because any
// store can place them; each piece prints it, and React keeps one copy a
// page. `TrackShopStyle` dresses the shop around them and is printed only by
// the look's own header and footer.
// =====================================================================

import { FIT_CSS } from "../../../helpers/fit";
import { PROMO_CSS } from "../page-parts";
import { pagesOpeningWith, shopCss } from "../shop.css";
import { DIVE } from "./dive.css";
import { GOAL } from "./goal.css";
import { TILE } from "./pitch";
import { PATCH, SHELVES } from "./shelf.css";
import { SHIRT } from "./shirt.css";
import { STAGE } from "./stage.css";

const ROOT = "[data-store-root]";

/** What the size sheet and its button are painted with, in every part. Anton
 *  has one weight, as heavy as other faces' 900: nothing may smear it bolder. */
const KIT = `:is(.t1k-open,.t1k-team,.t1k-field,.t1k-dive,[data-piece-stage=track]){--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);--t1-title-weight:900;font-synthesis-weight:none}`;

/** A page that opens on the wall: the header lies over it. */
const OPEN = pagesOpeningWith("[data-goal-shot],.t1k-dept", "track");

const CHROME = `
.t1-head{--count:var(--bk-primary);--on-count:var(--bk-on-primary);--menu:var(--bk-ink);--on-menu:var(--bk-surface);--head-ground:${TILE} 0 0/150rem var(--bk-surface)}
.t1-head::before{background-blend-mode:hard-light}
${shopCss(OPEN)}
${OPEN} .t1k-open{--top:0px;--lay:3.5rem}
${OPEN} .t1k-field:has(.t1k-dept){padding-top:4.5rem}
@media (min-width:1024px){${OPEN} .t1k-open{--lay:4.5rem}${OPEN} .t1k-field:has(.t1k-dept){padding-top:6rem}}
`;

/** The shared sections on the same ground, under the whole page. */
const SHARED = `
${ROOT}{background:${TILE} 0 0/150rem var(--bk-surface)!important;background-blend-mode:hard-light!important;--bk-radius-pill:0px!important;font-synthesis-weight:none}
${ROOT} .rounded-full,${ROOT} [class*="rounded-["],${ROOT} .rounded-2xl,${ROOT} .rounded-xl,${ROOT} .rounded-bk-pill{border-radius:0!important}
${ROOT} [data-section-type=announcement_bar]>div{background:var(--bk-ink)!important;color:var(--bk-surface)!important;border:0!important}
${ROOT} [data-section-type=announcement_bar] .font-label{font-family:var(--bk-font-body);font-size:.8125rem;font-weight:500;letter-spacing:0;text-transform:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee{display:flex;justify-content:center;animation:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span+span,${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span>span:last-child>[aria-hidden]{display:none}
`;

const sheet = (...parts: string[]) => parts.join("").replace(/\n/g, "");
const PIECES_CSS = sheet(FIT_CSS, PROMO_CSS, KIT, GOAL, SHIRT, PATCH, SHELVES, DIVE, STAGE);
const SHOP_CSS = sheet(CHROME, SHARED);

export function TrackStyle() {
  return (
    <style href="bk-t1_track" precedence="bk-sections">
      {PIECES_CSS}
    </style>
  );
}

export function TrackShopStyle() {
  return (
    <>
      <TrackStyle />
      <style href="bk-t1_track-shop" precedence="bk-sections">
        {SHOP_CSS}
      </style>
    </>
  );
}
