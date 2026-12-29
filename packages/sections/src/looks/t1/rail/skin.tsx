// =====================================================================
// The abaya shop's stylesheets
// =====================================================================
// One plaster wall in hard sun, a brass rail, and what hangs from it. The
// brand kit carries the colours, so a merchant's own palette repaints the
// wall, the words and the buttons; brass stays brass. The sun comes from the
// upper left in every photo and every shadow, in every language.
//
// `RailStyle` dresses the look's own pieces and nothing else, because any
// store can place them; each piece prints it, and React keeps one copy a
// page. `RailShopStyle` dresses the shop around them (header, menu, footer,
// cart, order form) and is printed only by the look's own header and footer.
// =====================================================================

import { FIT_CSS } from "../../../helpers/fit";
import { PROMO_CSS } from "../page-parts";
import { pagesOpeningWith, shopCss } from "../shop.css";
import { NARROW, WIDE } from "../windows";
import { BEAM, brass, CAST, CORNER, CUT_OUT, cast, ROD, rod, SHADE, shade, TILE, WALL } from "./brass";
import { ENDING } from "./ending.css";
import { RAIL_PAGES } from "./pages.css";
import { PASSAGE } from "./passage.css";
import { ROW } from "./row.css";
import { BAY, SHELVES } from "./shelf.css";
import { BOX } from "./spots";
import { STAGE } from "./stage.css";

const ROOT = "[data-store-root]";

/** What the size sheet and its button are painted with, in every part. */
const KIT = `:is(.t1r-open,.t1r-wall,.t1r-stand,.t1r-pass,[data-piece-stage=rail]){--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-title-weight:900}`;

/** What hangs: a garment on its own hanger, or a print or a card on the clips
 *  of one. Its box is a hanger wide and hangs from the top of `--w`. */
const HUNG = `
.t1r-hung{position:absolute;inset:0;display:block}
.t1r-hung img{max-width:none;object-fit:cover}
[data-hung=cut]>img:first-child{filter:${cast("1.5px")}}
.t1r-hung .t1r-dim{opacity:var(--dark,0)}
img.t1r-dim{filter:brightness(0)}
.t1r-print{position:absolute;top:calc(var(--pw)*.156);left:50%;width:calc(var(--pw)*.94);aspect-ratio:3/4;translate:-50% 0;background:#fdfdf8;box-shadow:var(--sx) var(--sy) 2px ${shade(40)}}
i.t1r-dim{position:absolute;inset:0;background:#0b0d04}
.t1r-clip{position:absolute;top:0;left:50%;width:var(--pw);aspect-ratio:1000/176;translate:-50% 0;background:url(/looks/t1/rail-clip.webp) 0 0/100% 100%;filter:${cast("1.5px")}}
.t1r-named{position:absolute;inset:0;display:grid;align-content:center;padding:12%;color:#22270f;font-weight:900;line-height:1.2;text-align:center}
`;

/** The page's opening: the rail across a phone, or from the edge of a computer
 *  to a brass ball beside the title. */
const OPENING = `
.t1r-open{--top:3.5rem;--lay:1rem;--tall:max(calc(100svh - var(--t1-promo,0px) - var(--top)),30rem);--drop:1.4;${SHADE};position:relative;isolation:isolate;height:var(--tall);overflow:clip;color:var(--bk-ink);${WALL}}
.t1r-open[data-prints]{--drop:1.41}
.t1r-open::before{content:"";position:absolute;inset:0;z-index:-1;background:${CORNER("38vw")}}
[data-bk-scheme=dark] .t1r-open::before{${BEAM("38vw")}}
.t1r-words{font-weight:900;line-height:1.14}
.t1r-room{touch-action:pan-y;user-select:none;-webkit-user-select:none;cursor:grab}
.t1r-room[data-held]{cursor:grabbing}
.t1r-scene{${CAST};position:absolute;inset:0}
.t1r-line{position:absolute;top:calc(var(--rod) - var(--w)*.019);width:0;perspective:1400px;perspective-origin:0 14rem}
.t1r-place{position:absolute;top:0;left:calc(var(--w)*${-BOX / 2});width:calc(var(--w)*${BOX});height:calc(var(--w)*var(--drop));transform:translate3d(calc(var(--w)*var(--x)),0,0) rotateY(var(--turn));transform-origin:50% 1.4%;will-change:transform}
.t1r-place[data-far]{visibility:hidden}
.t1r-hanger{position:absolute;inset:0;cursor:inherit;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
.t1r-hanger:focus-visible{outline:3px solid var(--bk-ink);outline-offset:4px}
.t1r-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-weight:900;line-height:1.25}
.t1r-name:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.25em}
.t1r-name:focus-visible{outline:3px solid var(--bk-ink);outline-offset:2px}
.t1r-price{flex:none;font-weight:900;line-height:1.3}
.t1r-go{display:flex;align-items:center;justify-content:center;gap:.5rem;width:100%;min-height:3.25rem;padding-inline:1rem;background:var(--bk-primary);color:var(--bk-on-primary);font-size:1.1875rem;font-weight:800;line-height:1.3;text-align:center;transition:background-color .15s,scale .15s}
.t1r-go:hover{background:color-mix(in srgb,var(--bk-primary) 88%,var(--bk-on-primary))}
.t1r-go:active{scale:.985}
.t1r-go:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
@media (prefers-reduced-motion:no-preference){
.t1r-who>*{animation:t1r-in .3s cubic-bezier(.2,.7,.2,1)}
}
@keyframes t1r-in{from{opacity:0;transform:translateY(.375rem)}}
@media ${NARROW}{
.t1r-open{display:flex;flex-direction:column;padding-top:var(--lay)}
.t1r-title{--fit-max:calc(min(4.75rem,17svh)/var(--long));flex:none;padding-inline:1rem;text-align:center}
.t1r-title[data-hangs]{padding-bottom:calc(var(--fit-max)*.06)}
.t1r-words>.t1r-words-short{display:none}
.t1r-room{position:relative;flex:1;min-height:0;margin-top:.5rem;container-type:size}
.t1r-scene{--rod:.375rem;--pw:min(86cqw,calc((100cqh - .5rem)/1.5));--w:min(calc((100cqh - .5rem)/1.49),118cqw)}
[data-prints] .t1r-scene{--w:var(--pw)}
.t1r-rod{top:var(--rod);inset-inline:-2rem}
.t1r-rod>i{display:none}
.t1r-line{inset-inline-end:50%}
.t1r-buy{flex:none;padding:0 1rem 1rem}
.t1r-who{display:flex;align-items:center;justify-content:space-between;gap:1rem;height:4rem;padding-bottom:.25rem}
.t1r-name{margin-block:-.5rem;border-block:.5rem solid transparent;font-size:1.5rem;line-height:1.2}
.t1r-name[data-long]{font-size:1.125rem}
.t1r-price{font-size:1.5rem}
}
@media ${WIDE}{
.t1r-open{--lay:1.25rem;--front:31%;--free:calc(var(--tall) - var(--lay) - 3.5rem);--pw:min(calc(var(--free)/1.41),29vw);--w:min(calc(var(--free)/1.4),31vw);--rod:calc(var(--lay) + 1.5rem + (var(--free) - var(--w)*var(--drop))/2);--column:calc(100% - var(--front) - var(--w)*1.1 - 4.5rem)}
.t1r-open[data-prints]{--w:var(--pw)}
.t1r-open::before{background:${CORNER("17vw")}}
[data-bk-scheme=dark] .t1r-open::before{${BEAM("17vw")}}
.t1r-room{position:absolute;inset:0}
.t1r-place{transform:translate3d(calc(var(--w)*var(--x-wide)),0,0) rotateY(var(--turn))}
.t1r-rod{top:var(--rod);inset-inline:calc(100% - var(--front) - var(--w)*1.02) 0}
.t1r-line{inset-inline-end:var(--front)}
.t1r-title{--fit-max:calc((var(--w)*var(--drop) - 13rem)/var(--short)/1.02);position:absolute;top:calc(var(--rod) - .75rem);inset-inline-start:2rem;width:var(--column);line-height:1.02;pointer-events:none}
.t1r-words>.t1r-words-long{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1r-buy{position:absolute;bottom:calc(var(--tall) - var(--rod) - var(--w)*var(--drop));inset-inline-start:2rem;width:min(var(--column),26rem)}
.t1r-who{margin-bottom:1.25rem}
.t1r-name{font-size:clamp(1.625rem,2.3vw,2.75rem)}
.t1r-name[data-long]{font-size:clamp(1.25rem,1.6vw,2rem)}
.t1r-price{display:block;margin-top:.125rem;font-size:clamp(1.625rem,2.3vw,2.75rem)}
.t1r-go{min-height:4rem;font-size:1.375rem}
}
@media (min-width:1024px){.t1r-open{--top:4.5rem}}
@media (min-width:760px) and (min-aspect-ratio:1/1) and (max-aspect-ratio:3/2){.t1r-open:not([data-prints]){--w:min(calc(var(--free)/1.4),35vw)}}
`;

/** A page that opens on the wall: the header lies over it. */
const OPEN = pagesOpeningWith("[data-clothes-rail],.t1r-dept", "rail");

/** The bar stands on the wall too, and once the page moves it ends in a rail
 *  of its own. */
const CHROME = `
.t1-head{--count:var(--bk-accent);--on-count:var(--bk-words-on-accent);--menu:var(--bk-ink);--on-menu:var(--bk-surface);--head-ground:${brass()} 0 100%/100% .25rem no-repeat,${TILE} 0 0/56rem var(--bk-surface)}
.t1-head::before{background-blend-mode:normal,hard-light;box-shadow:0 .25rem .375rem -.125rem color-mix(in srgb,var(--bk-ink) 30%,transparent)}
.t1-head .t1-menu-photo:has(${CUT_OUT}){${SHADE};--rod:.25rem;--fall:.375rem;--hang:.5rem;--lit:var(--bk-surface);background:${rod("var(--hang)")},${TILE} 0 0/56rem var(--lit);background-blend-mode:normal,normal,hard-light}
[data-bk-scheme=dark] .t1-head .t1-menu-photo{--lit:color-mix(in srgb,var(--bk-surface) 66%,var(--bk-ink))}
.t1-head .t1-menu-photo ${CUT_OUT}{padding:calc(var(--hang) - .0625rem) .375rem .875rem;object-fit:contain;object-position:50% 0;transform-origin:50% var(--hang);filter:drop-shadow(var(--fall) var(--fall) 1px ${shade(40)});transition:rotate .7s cubic-bezier(.3,1.6,.5,1)}
.t1-head .t1-menu-photo ${CUT_OUT}{left:-15%!important;right:-15%!important;width:130%!important;max-width:none}
@media (hover:hover){.t1-head .t1-menu-rooms a:hover ${CUT_OUT}{scale:1;rotate:3.5deg}}
@media (min-width:1024px){.t1-head .t1-menu-photo:has(${CUT_OUT}){--rod:.5rem;--fall:.75rem;--hang:1.25rem}.t1-head .t1-menu-photo ${CUT_OUT}{padding-bottom:1.75rem}}
${shopCss(OPEN)}
${ENDING}
${OPEN} .t1r-open{--top:0px;--lay:3.5rem}
${OPEN} .t1r-wall:has(.t1r-dept){padding-top:4.75rem}
@media (min-width:1024px){${OPEN} .t1r-open{--lay:4.5rem}${OPEN} .t1r-wall:has(.t1r-dept){padding-top:6rem}}
`;

/** The shared sections on the same wall: one ground under the whole page. */
const SHARED = `
${ROOT}{--t1r-tile:none;--t1r-ground:transparent;background:${TILE} 0 0/56rem var(--bk-surface)!important;background-blend-mode:hard-light!important;--bk-radius-pill:0px!important;--bk-divider:color-mix(in srgb,var(--bk-ink) 34%,transparent)!important}
${ROOT} .rounded-full,${ROOT} [class*="rounded-["],${ROOT} .rounded-2xl,${ROOT} .rounded-xl,${ROOT} .rounded-bk-pill{border-radius:0!important}
${ROOT} [data-section-type=announcement_bar]>div{background:var(--bk-ink)!important;color:var(--bk-surface)!important;border:0!important}
${ROOT} [data-section-type=announcement_bar] .font-label{font-family:var(--bk-font-body);font-size:.8125rem;font-weight:500;letter-spacing:0;text-transform:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee{display:flex;justify-content:center;animation:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span+span,${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span>span:last-child>[aria-hidden]{display:none}
`;

const sheet = (...parts: string[]) => parts.join("").replace(/\n/g, "");
const PIECES_CSS = sheet(FIT_CSS, PROMO_CSS, KIT, ROD, HUNG, BAY, OPENING, SHELVES, ROW, PASSAGE, STAGE);
const SHOP_CSS = sheet(CHROME, SHARED, RAIL_PAGES);

export function RailStyle() {
  return (
    <style href="bk-t1_rail" precedence="bk-sections">
      {PIECES_CSS}
    </style>
  );
}

export function RailShopStyle() {
  return (
    <>
      <RailStyle />
      <style href="bk-t1_rail-shop" precedence="bk-sections">
        {SHOP_CSS}
      </style>
    </>
  );
}
