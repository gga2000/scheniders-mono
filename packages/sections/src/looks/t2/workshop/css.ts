// Workshop's page-wide skin: the pegboard, the hook, the tape measure and
// the warning stripes.

import { CUT_OUT, PRODUCT_PAGE_CSS } from "../page-skin";
import { evenWallCss, moreTileCss, ON_PHONE } from "../wall";

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const WORKSHOP_PARTS = `
.ws-board{background-color:var(--bk-surface);background-image:radial-gradient(circle at 50% 45%,color-mix(in srgb,var(--bk-ink) 62%,var(--bk-surface)) 0 2.4px,color-mix(in srgb,var(--bk-surface) 40%,white) 2.8px 3.6px,transparent 4px);background-size:28px 28px;background-position:50% 0}
/* Over the top edge of what hangs in a square box: a print starts 6% down, an example tool 6.9%. */
.ws-hook{position:absolute;left:50%;top:calc(6.9% - 10px);width:9px;height:16px;margin-left:-4.5px;border-radius:2px 2px 5px 5px;background:linear-gradient(90deg,var(--bk-ink),color-mix(in srgb,var(--bk-ink) 55%,var(--bk-surface)) 45%,var(--bk-ink));box-shadow:0 3px 3px rgb(0 0 0/.3)}
.ws-hazard{background:repeating-linear-gradient(-45deg,var(--bk-primary) 0 22px,var(--bk-ink) 22px 44px)}
.ws-tape{background-color:var(--bk-primary);background-image:linear-gradient(var(--bk-ink),var(--bk-ink)),repeating-linear-gradient(90deg,var(--bk-ink) 0 1.5px,transparent 1.5px 50px),repeating-linear-gradient(90deg,var(--bk-ink) 0 1px,transparent 1px 10px);background-size:100% 1.5px,100% 11px,100% 6px;background-position:0 100%,0 100%,0 100%;background-repeat:no-repeat}
.ws-tag{background:var(--bk-surface-alt);clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%,0 18px)}
.ws-tag:before{content:"";position:absolute;top:7px;left:50%;width:11px;height:11px;margin-left:-5.5px;border-radius:50%;background:var(--bk-ink);box-shadow:0 0 0 3px var(--bk-primary)}
/* A shop's own photo: printed on paper and hung, never laid bare on the board. */
.ws-print{background:color-mix(in srgb,var(--bk-surface-alt) 30%,white);box-shadow:0 1px 1px rgb(0 0 0/.22),0 14px 20px -12px rgb(0 0 0/.5)}
@keyframes ws-swing{0%{transform:rotate(var(--sw,8deg))}30%{transform:rotate(calc(var(--sw,8deg)*-.55))}60%{transform:rotate(calc(var(--sw,8deg)*.25))}82%{transform:rotate(calc(var(--sw,8deg)*-.1))}100%{transform:none}}
@keyframes ws-pull{from{transform:translateX(var(--rest,70%))}to{transform:none}}
@media (prefers-reduced-motion:no-preference){
.ws-swing{transform-origin:50% 0;animation:ws-swing 1.7s ease-out both}
.group:hover .ws-nudge{transform-origin:50% 0;animation:ws-swing 1.1s ease-out}
@supports (animation-timeline:scroll()){
.ws-pull{animation:ws-pull linear both;animation-timeline:scroll(root)}
}}
${evenWallCss(".ws-wall")}
${ON_PHONE}{
.ws-wall>:last-child:nth-child(odd){grid-column:1/-1;justify-self:center;width:50%}
.ws-wall>:first-child:last-child{width:78%}
}
${moreTileCss(".ws-wall", { ground: "var(--bk-primary)", ink: "var(--bk-on-primary)", number: "var(--bk-on-primary)", pill: "var(--bk-ink)", pillInk: "var(--bk-primary-on-ink)", corner: "0", pillCorner: "4px" })}.ws-wall>[data-load-more]{margin:16px 8px 0;clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%,0 18px)}
`;

/** The rest of the page, only in a store that wears this look. */
export const WORKSHOP_CSS = `
[data-store-root]{--bk-letter:var(--bk-primary);--bk-letter-weight:900;--t2-letter-ground:none;--t2-corner:4px;--t2-button:4px;--t2-pick:4px;--t2-card:4px;--t2-tile:var(--bk-surface-alt);--t2-edge:var(--bk-ink);--t2-picked:var(--bk-primary);--t2-picked-edge:var(--bk-ink);--t2-on-picked:var(--bk-on-primary);--t2-stage:3px;--t2-thumb:3px;--t2-bar:100px;--t2-gap:28px}
:has(>[data-section-type="shop_promises"]:last-child)+[data-section-type="site_footer"]>footer{margin-top:0}
[data-store-root]{background:var(--bk-surface)}
[data-pdp-info-plain] h1{font-size:clamp(32px,9.5vw,58px);line-height:1.4;font-weight:900}
[data-pdp-info-plain] h1+div>bdi{font-size:clamp(28px,7.5vw,42px);font-weight:900;line-height:1.5;background:var(--bk-primary);color:var(--bk-on-primary);padding:4px 14px}
/* This title font's equal-width digits stand far apart. */
[data-store-root] .tabular-nums{font-variant-numeric:normal}
[data-section-type="pdp_gallery"]{background-color:var(--bk-surface);background-image:radial-gradient(circle at 50% 45%,color-mix(in srgb,var(--bk-ink) 62%,var(--bk-surface)) 0 2.4px,transparent 3px);background-size:28px 28px}
[data-section-type="pdp_gallery"] section{position:relative;padding:28px 14px 20px}
/* A shop's own photo hangs there as a print on paper, from one hook. */
[data-gallery-stage]{padding:10px;background-color:var(--bk-surface-alt);box-shadow:0 1px 1px rgb(0 0 0/.22),0 18px 26px -16px rgb(0 0 0/.55)}
[data-section-type="pdp_gallery"] section::before{content:"";position:absolute;z-index:1;top:16px;left:50%;width:11px;height:20px;margin-left:-5.5px;border-radius:2px 2px 6px 6px;background:linear-gradient(90deg,var(--bk-ink),color-mix(in srgb,var(--bk-ink) 55%,var(--bk-surface)) 45%,var(--bk-ink));box-shadow:0 3px 3px rgb(0 0 0/.3)}
/* Our cut-outs hang bare: off their white ground and solid, so the board never shows through (LiftFilter),
   and by the hook: each file has 6.9% of white above its tool. */
[data-gallery-stage]:has(img${CUT_OUT}){padding-top:0;background-color:transparent;box-shadow:none}
[data-section-type="pdp_gallery"] img${CUT_OUT}{filter:url(#t2-lift);object-position:50% 0;transform:translateY(-6.9%)}
/* Safety yellow is a ground, never ink, on these light pages. */
:is([data-section-type="cart_line_items"],[data-section-type="cart_summary"],[data-section-type="checkout_form"],[data-section-type="checkout_order_summary"],[data-section-type="order_tracker"],[data-section-type="pdp_variants"],[data-section-type="pdp_info_block"]) .text-bk-primary{color:var(--bk-ink)}
[data-facts="plate"]{border-radius:4px}
[data-buy-button] button{border:2px solid var(--bk-ink)!important}
${PRODUCT_PAGE_CSS}
`;
