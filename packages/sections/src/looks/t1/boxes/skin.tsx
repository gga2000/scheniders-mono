// =====================================================================
// The boxes look's stylesheets
// =====================================================================
// A shop made of its own shoe boxes: real card, a lid that sits a little
// proud of the front, tissue paper, and a printed label with the name, the
// price and the sizes. They stand in a room of plain light. The files under
// /looks/t1 are maps of light, not colour (hard-light over the brand's own),
// so a merchant's palette paints the boxes and the room.
//
// `BoxesStyle` dresses the look's own pieces and nothing else, because any
// store can place them; each piece prints it, and React keeps one copy a
// page. `BoxesShopStyle` dresses the shop around them (header, menu,
// footer, cart, order form) and is printed only by the look's own header
// and footer.
// =====================================================================

import { FIT_CSS } from "../../../helpers/fit";
import { PROMO_CSS } from "../page-parts";
import { pagesOpeningWith, shopCss } from "../shop.css";

const ROOT = "[data-store-root]";

/** The room the boxes stand in: light from one side, a floor near the end. */
export const room = (file: "m" | "d", at: string) =>
  `background:var(--bk-surface) url(/looks/t1/boxes-room-${file}.webp) ${at}/cover;background-blend-mode:hard-light`;

/** A box, closed or open, and the label on it. */
const BOXES = `
.t1b-stack{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-sheet:var(--bk-surface-alt);--t1-opt:var(--bk-surface);--t1-photo:var(--bk-surface);--t1-title-weight:800;--frame:color-mix(in srgb,var(--bk-surface-alt) 84%,var(--bk-ink));--frame-edge:color-mix(in srgb,var(--bk-surface-alt) 45%,var(--bk-ink))}
[data-tone=blue]{--face:var(--bk-accent)}
[data-tone=dark]{--face:var(--bk-primary)}
.t1b-lid,.t1b-front{display:block;background-color:var(--face);background-size:100% 100%;background-blend-mode:hard-light}
.t1b-lid{position:relative;z-index:1;margin-inline:-1.1%;background-image:url(/looks/t1/box-lid.webp);border-radius:3px 3px 4px 4px}
.t1b-front{position:relative;background-image:url(/looks/t1/box-front.webp);border-radius:0 0 3px 3px}
.t1b-tag{background:var(--bk-surface-alt);color:var(--bk-ink);box-shadow:0 0 0 3px var(--frame),0 0 0 4px var(--frame-edge),0 3px 6px rgb(0 0 0/.35)}
`;

/** A page that opens in the room: the header lies over it. */
const OPEN = pagesOpeningWith("[data-box-stack]", "boxes");

/** The opening: one box open, the others in a tower. `--w` is how wide the
 *  open box is; the piece and the tissue in it are sized by it. */
const STACK = `
.t1b-stack{--top:3.5rem;--lay:0px;--peek:5.25rem;--line:1;--w:calc(100vw - 1.25rem);position:relative;isolation:isolate;overflow:clip;scroll-margin-top:var(--top);color:var(--bk-ink);${room("m", "50% 100%")}}
.t1b-stack::after{content:"";position:absolute;inset:auto 0 0;z-index:-1;height:3.5rem;background:linear-gradient(transparent,var(--bk-surface))}
.t1b-stage{--h:max(calc(100svh - var(--t1-promo,0px) - var(--top) - var(--peek)),32rem);display:flex;flex-direction:column;height:var(--h);padding:var(--lay) .625rem 0}
.t1b-title{--fit-max:calc((var(--h) - var(--lay) - 12.5rem - var(--w) * .49) / var(--long) / var(--line));flex:none;font-weight:800;line-height:var(--line);text-align:center}
.t1b-title .fit{line-height:var(--line)}
.t1b-title-long{display:block}
.t1b-title-short{display:none}
.t1b-in{position:relative;flex:1;min-height:0;margin-top:-4vw}
.t1b-paper{position:absolute;inset:0;clip-path:inset(-10% -8% 0)}
.t1b-paper i{--p:calc(var(--w) * 1.02);position:absolute;left:50%;top:max(calc(100% - var(--p) * .483 + .5rem),4%);width:var(--p);aspect-ratio:900/435;margin-left:calc(var(--p) / -2);background:url(/looks/t1/tissue.webp) 0 0/100% 100%}
.t1b-pair{position:absolute;inset:0;display:none}
.t1b-pair[data-on]{display:block}
.t1b-pair>span{position:absolute;inset-inline:0;margin:auto}
.t1b-pair[data-cut]{z-index:4}
.t1b-pair[data-cut]>span{inset-block:calc(var(--w) * -.03) calc(var(--w) * -.025 - min(var(--w) * .043,1.125rem));inset-inline:-2%}
.t1b-pair[data-cut] img{object-fit:contain;object-position:50% 100%;mask-image:linear-gradient(to top,transparent,#000 calc(var(--w) * .026))}
.t1b-pair:not([data-cut]){z-index:2;clip-path:inset(-10rem -5% -1rem)}
.t1b-pair:not([data-cut])>span{bottom:-1rem;height:min(calc(100% - 1.375rem),var(--w) * .78);aspect-ratio:1;border:.5rem solid var(--bk-surface-alt);box-shadow:0 1px 2px rgb(0 0 0/.3),0 12px 22px -10px rgb(0 0 0/.55)}
.t1b-pair:not([data-cut]) img{object-fit:cover}
.t1b-off{position:absolute!important;inset:auto 0 -.375rem;z-index:3!important;height:1.875rem;opacity:0}
.t1b-open{z-index:3;flex:none;padding:.875rem .5rem .625rem;background-size:100% 112%;background-position:50% 100%;box-shadow:inset 0 2px 0 rgb(255 255 255/.35)}
.t1b-label{display:grid;gap:.625rem;padding:.625rem .75rem .875rem}
.t1b-who{display:flex;align-items:baseline;justify-content:space-between;gap:1rem}
.t1b-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:1.25rem;font-weight:700;line-height:1.55}
.t1b-price{flex:none;font-size:1.5rem;font-weight:800;line-height:1.3}
.t1b-asks{display:grid;gap:.5rem}
.t1b-label .t1-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(2.375rem,1fr));gap:.3125rem;margin:0}
.t1b-label .t1-opts:has(>:nth-child(8)){grid-template-columns:repeat(4,1fr)}
.t1b-label .t1-opts:has(>:nth-child(9)){grid-template-columns:repeat(5,1fr)}
.t1b-label .t1-opts:has(>:nth-child(11)){grid-template-columns:repeat(6,1fr)}
.t1b-label .t1-opts[data-wide]{display:flex;flex-wrap:wrap}
.t1b-label .t1-opt{min-height:2.875rem;padding-inline:.25rem;border:2px solid currentColor;background:none;font-size:1.125rem;font-weight:700}
.t1b-label [data-wide] .t1-opt{padding-inline:.75rem;font-size:1rem}
.t1b-label .t1-opt[aria-pressed=true]{border-color:var(--bk-ink);background:var(--bk-ink);color:var(--bk-surface-alt)}
.t1b-label .t1-opt:disabled{color:color-mix(in srgb,var(--bk-ink) 45%,var(--bk-surface-alt));border-width:1px}
.t1b-label .t1-opts[data-want]{outline-offset:3px}
.t1b-add{display:flex;align-items:center;justify-content:center;gap:.5rem;min-height:3.375rem;padding-inline:1.25rem;background:var(--bk-primary);color:var(--bk-on-primary);font-size:1.1875rem;font-weight:700;white-space:nowrap;transition:background-color .15s,transform .15s}
.t1b-add:hover{background:color-mix(in srgb,var(--bk-primary) 84%,black)}
.t1b-add:active{transform:translateY(1px)}
.t1b-add:focus-visible,.t1b-name:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px}
.t1b-tower{padding:0 .625rem 1.75rem}
.t1b-tower ul{position:relative}
.t1b-tower ul::after,.t1b-stage::after{content:"";position:absolute;z-index:-1;height:1.75rem;background:radial-gradient(closest-side,color-mix(in srgb,var(--bk-ink) 55%,transparent),transparent)}
.t1b-tower ul::after{inset:calc(100% - .875rem) -2% auto}
.t1b-hint{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1b-tower li{translate:calc(var(--push) * .6)}
.t1b-box{position:relative;display:grid;grid-template-rows:29fr 71fr;height:6.25rem}
.t1b-box .t1b-front{display:grid;padding:.75rem 6% .625rem}
.t1b-box .t1b-tag{display:flex;align-items:center;justify-content:space-between;gap:.875rem;padding-inline:.875rem}
.t1b-tag-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;font-size:1rem;font-weight:600;line-height:1.5}
.t1b-tag-price{flex:none;font-size:1.125rem;font-weight:800}
.t1b-box .t1b-lid{transition:transform .4s cubic-bezier(.3,1.6,.5,1)}
.t1b-box:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px;z-index:2}
.t1b-box,.t1b-open{view-transition-class:t1b}
::view-transition-group(*.t1b){animation-duration:.46s;animation-timing-function:cubic-bezier(.3,1.15,.4,1)}
::view-transition-old(*.t1b),::view-transition-new(*.t1b){height:100%}
@media (min-height:770px) and (max-width:1023px){
.t1b-title{--line:.9;--fit-max:calc((var(--h) - var(--lay) - 12.5rem - var(--w) * .46) / 2.06)}
.t1b-title-long{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1b-title-short{display:block}
}
@media (min-width:1024px){
.t1b-stack{--top:4.5rem;--w:52vw;--H:clamp(33rem,calc(100svh - var(--t1-promo,0px) - var(--top)),75rem);display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr) 62vw;height:var(--H);${room("d", "50% 100%")}}
.t1b-stage{--h:var(--H);position:relative;grid-area:1/2;min-height:0;padding:calc(var(--lay) - .75rem) 2.5vw 1.75rem}
.t1b-stage::after{inset:auto 0 .75rem;width:calc(var(--w) * 1.06);margin-inline:auto}
.t1b-title{--fit-max:calc(var(--h) * .25 / var(--long))}
.t1b-in{width:var(--w);margin:calc(var(--h) * -.07) auto 0}
.t1b-pair[data-cut]>span{inset-block:calc(var(--w) * -.05) calc(var(--w) * -.025 - min(var(--w) * .035,1.75rem));inset-inline:1%}
.t1b-pair:not([data-cut])>span{height:min(calc(100% - var(--h) * .07 - 1.375rem),var(--w) * .6)}
.t1b-off{height:3.5rem}
.t1b-open{width:var(--w);margin-inline:auto;padding:1.125rem .875rem .875rem}
.t1b-label{grid-template-columns:minmax(0,1fr) auto;gap:.75rem 1.25rem;padding:.75rem 1.5rem 1.125rem}
.t1b-who{grid-column:1/-1}
.t1b-name{font-size:clamp(1.375rem,2vw,2.25rem)}
.t1b-price{font-size:clamp(1.625rem,2.4vw,2.75rem)}
.t1b-tower li{translate:var(--push)}
.t1b-label .t1-opts{display:flex;flex-wrap:wrap;width:fit-content}
.t1b-label .t1-opt{min-width:max(2.75rem,min(3.35vw,4rem));min-height:max(2.75rem,min(3.35vw,4rem));font-size:clamp(1.0625rem,1.25vw,1.625rem)}
.t1b-add{grid-column:2;align-self:end;min-height:max(2.75rem,min(3.35vw,4rem));padding-inline:clamp(1.25rem,2.4vw,3.5rem);font-size:clamp(1.0625rem,1.3vw,1.75rem)}
.t1b-tower{--bh:min(max(7.75rem,6.6vw),calc((var(--H) - 10.5rem) / min(var(--n),6)));grid-area:1/1;align-self:end;width:27vw;padding:0 0 1.75rem;margin-inline-start:2.5rem}
.t1b-hint{position:static;width:auto;height:auto;clip-path:none;margin-bottom:1.25rem;font-size:clamp(1.0625rem,1.2vw,1.5rem);font-weight:500;line-height:1.6}
.t1b-box{height:var(--bh)}
.t1b-box .t1b-front{padding:.875rem 11% .75rem 8%}
.t1b-tag-name{-webkit-line-clamp:2;font-size:clamp(1rem,1.1vw,1.625rem);line-height:1.45}
.t1b-tag-price{font-size:clamp(1.125rem,1.3vw,2rem)}
.t1b-tower li:nth-child(n+7){display:none}
[data-box-stack="1"]{grid-template-columns:minmax(0,1fr)}
[data-box-stack="1"] .t1b-stage{grid-area:1/1}
}
@media (min-width:1024px) and (hover:hover){
.t1b-box:hover .t1b-lid{transform:translateY(-14%) rotate(-1.8deg)}
}
@media (prefers-reduced-motion:no-preference){
.t1b-off{animation:t1b-off .62s cubic-bezier(.3,.5,.4,1) .1s both}
.t1b-paper i{animation:t1b-rise .55s cubic-bezier(.2,.9,.3,1.25) .28s backwards}
.t1b-pair[data-on]>span{transform-origin:50% 100%;animation:t1b-out .8s .34s backwards}
.t1b-pair[data-cut][data-on]{animation:t1b-over .8s steps(1) .34s backwards}
}
@media (min-width:1024px) and (prefers-reduced-motion:no-preference){
.t1b-tower li{animation:t1b-drop .7s linear(0,.3 14%,1 38%,.96 46%,.94 52%,.97 60%,1 68%,.99 78%,1) backwards;animation-delay:calc((var(--n) - var(--at)) * 60ms)}
}
@keyframes t1b-off{0%{opacity:1}62%{opacity:1;transform:translate(13%,-430%) rotate(-15deg)}to{opacity:0;transform:translate(19%,-590%) rotate(-20deg)}}
@keyframes t1b-rise{from{transform:translateY(92%) scaleX(.8)}}
@keyframes t1b-out{0%{transform:translateY(72%) scale(.7);animation-timing-function:cubic-bezier(.2,.7,.4,1)}52%{transform:translateY(-13%) scale(1);animation-timing-function:cubic-bezier(.5,0,.8,.5)}78%{transform:translateY(1.2%) scale(1.012,.985);animation-timing-function:ease-out}to{transform:none}}
@keyframes t1b-over{0%{z-index:1;clip-path:inset(-10rem -5% 0)}52%{z-index:4;clip-path:none}}
@keyframes t1b-drop{from{transform:translateY(-60svh)}}
`;

const CHROME = `
.t1-head{--head-weight:800;--count:var(--bk-danger);--menu:var(--bk-primary);--on-menu:var(--bk-on-primary)}
.t1-foot{--head-weight:800;--foot:var(--bk-primary);--on-foot:var(--bk-on-primary)}
${shopCss(OPEN)}
${OPEN} .t1b-stack{--top:0px;--lay:3.5rem}
@media (min-width:1024px){${OPEN} .t1b-stack{--lay:4.5rem}}
`;

/** The shared sections in the look's clothes: product, cart, checkout,
 *  search, thank-you, tracking and the policy pages. */
const SHARED = `
${ROOT} [data-section-type=announcement_bar]>div{border:0!important;background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important}
${ROOT} [data-section-type=announcement_bar] .font-label{font-family:var(--bk-font-body);font-size:.8125rem;font-weight:500;letter-spacing:0;text-transform:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee{display:flex;justify-content:center;animation:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span+span,${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span>span:last-child>[aria-hidden]{display:none}
`;

const sheet = (...parts: string[]) => parts.join("").replace(/\n/g, "");
const PIECES_CSS = sheet(FIT_CSS, PROMO_CSS, BOXES, STACK);
const SHOP_CSS = sheet(CHROME, SHARED);

export function BoxesStyle() {
  return (
    <style href="bk-t1_boxes" precedence="bk-sections">
      {PIECES_CSS}
    </style>
  );
}

export function BoxesShopStyle() {
  return (
    <>
      <BoxesStyle />
      <style href="bk-t1_boxes-shop" precedence="bk-sections">
        {SHOP_CSS}
      </style>
    </>
  );
}
