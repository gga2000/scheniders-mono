// Enamel's page-wide skin: the awning edge, the checkered floor and the
// enamel plate, the three things this shop is made of.

import { CUT_OUT, PRODUCT_PAGE_CSS } from "../page-skin";
import { evenWallCss, moreTileCss, ON_PHONE } from "../wall";

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const ENAMEL_PARTS = `
.en-awning{height:20px;background:radial-gradient(circle 16px at 16px 3px,var(--bk-primary) 97%,transparent),radial-gradient(circle 16px at 48px 3px,var(--bk-surface) 97%,transparent);background-size:64px 20px;filter:drop-shadow(0 3px 3px rgb(0 0 0/.2))}
.en-stripes{background:repeating-linear-gradient(90deg,var(--bk-primary) 0 32px,var(--bk-surface) 32px 64px)}
.en-floor{background:repeating-conic-gradient(var(--bk-primary) 0 25%,var(--bk-surface) 0 50%) 0 0/44px 44px}
.en-plate{background:linear-gradient(168deg,color-mix(in srgb,var(--bk-surface) 60%,white) 0 42%,var(--bk-surface) 58%);border-radius:999px;box-shadow:inset 0 0 0 2.5px var(--bk-primary),inset 0 0 0 5px var(--bk-surface),inset 0 0 0 6.5px var(--bk-primary),0 2px 5px rgb(0 0 0/.2)}
.en-door{background:var(--bk-surface-alt);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--bk-ink) 16%,transparent)}
.en-panel{position:relative;overflow:hidden;border-radius:6px;background:var(--bk-surface);--rim:clamp(2px,calc(var(--cm,4px)*.9),3.5px)}
.en-panel::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 var(--rim) var(--bk-primary),inset 0 0 0 calc(var(--rim) + 1.5px) var(--bk-surface);pointer-events:none}
.en-recess{background:var(--bk-surface);box-shadow:inset 18px 0 16px -16px rgb(0 0 0/.32),inset -18px 0 16px -16px rgb(0 0 0/.32)}
.en-kitchen{--cm:2.05px}
@media (min-width:1024px){.en-kitchen{--cm:3.5px}}
.en-wall{background:linear-gradient(color-mix(in srgb,var(--bk-surface) 75%,transparent) 0 2px,transparent 2px) 0 100%/var(--tile) var(--tile),linear-gradient(90deg,color-mix(in srgb,var(--bk-surface) 75%,transparent) 0 2px,transparent 2px) 50% 100%/var(--tile) var(--tile),var(--bk-surface-alt)}
.en-range{appearance:none;background:none}
.en-range::-webkit-slider-runnable-track{height:14px;border-radius:99px;box-shadow:inset 0 0 0 2px var(--bk-primary);background:linear-gradient(to var(--to),var(--bk-primary) var(--at),var(--bk-surface) var(--at))}
.en-range::-moz-range-track{height:14px;border-radius:99px;box-shadow:inset 0 0 0 2px var(--bk-primary);background:linear-gradient(to var(--to),var(--bk-primary) var(--at),var(--bk-surface) var(--at))}
.en-range::-webkit-slider-thumb{appearance:none;width:44px;height:44px;margin-top:-15px;border:0;border-radius:50%;background:linear-gradient(var(--bk-primary),var(--bk-primary)) 50% 7px/3px 13px no-repeat,radial-gradient(circle at 40% 30%,white,var(--bk-surface) 60%);box-shadow:inset 0 0 0 2.5px var(--bk-primary),0 3px 7px rgb(0 0 0/.28)}
.en-range::-moz-range-thumb{width:44px;height:44px;border:0;border-radius:50%;background:linear-gradient(var(--bk-primary),var(--bk-primary)) 50% 7px/3px 13px no-repeat,radial-gradient(circle at 40% 30%,white,var(--bk-surface) 60%);box-shadow:inset 0 0 0 2.5px var(--bk-primary),0 3px 7px rgb(0 0 0/.28)}
@keyframes en-swing{0%{transform:rotate(-7deg)}35%{transform:rotate(4deg)}65%{transform:rotate(-2deg)}100%{transform:none}}
@keyframes en-stand{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:no-preference){
.en-swing{transform-origin:50% -60px;animation:en-swing 1.5s cubic-bezier(.3,.7,.3,1) .15s both}
@supports (animation-timeline:view()){
.en-stand{animation:en-stand linear both;animation-timeline:view(block);animation-range:entry 0% entry 70%}
}}
${evenWallCss(".en-cupboards")}
${ON_PHONE}{
.en-cupboards>:last-child:nth-child(odd){grid-column:1/-1}
.en-cupboards>:last-child:nth-child(odd):not(:first-child) .en-inside{aspect-ratio:3/2}
}
${moreTileCss(".en-cupboards", { ground: "none", ink: "var(--bk-ink)", number: "var(--bk-primary-text)", pill: "var(--bk-primary)", pillInk: "var(--bk-on-primary)", corner: "0", pillCorner: "99px" })}`;

/** The rest of the page, only in a store that wears this look. */
export const ENAMEL_CSS = `
[data-store-root]{--bk-letter:var(--bk-primary);--bk-letter-weight:700;--t2-letter-ground:var(--bk-surface-alt);--t2-corner:999px;--t2-button:999px;--t2-pick:999px;--t2-card:24px;--t2-tile:transparent;--t2-edge:var(--bk-primary);--t2-picked:var(--bk-primary);--t2-on-picked:var(--bk-on-primary);--t2-stage:26px;--t2-thumb:14px;--t2-bar:96px;--t2-gap:24px}
:has(>[data-section-type="shop_promises"]:last-child)+[data-section-type="site_footer"]>footer{margin-top:0}
[data-store-root]{background:var(--bk-surface)}
/* This title font has a narrow space: «ضيف للسلة» read as one word. */
[data-store-root] :is(.font-bk-display,.font-display,.font-headline){word-spacing:.16em}
[data-store-root] :is(.font-bk-body,.font-body){word-spacing:0}
[data-pdp-info-plain] h1{font-size:clamp(34px,10vw,60px);line-height:1.3;font-weight:700;color:var(--bk-primary-text)}
[data-pdp-info-plain] h1+div>bdi{font-size:clamp(26px,7vw,38px);font-weight:700}
[data-section-type="pdp_gallery"] section{padding-inline:16px}
[data-store-root] :is([data-section-type="cart_line_items"],[data-section-type="checkout_form"],[data-section-type="pdp_gallery"],[data-section-type="order_tracker"],[data-section-type="policy_content"]){padding-top:22px}
/* No tile, but the page's colour again: on a computer the gallery sticks, and a photo melts only into what is painted inside it. */
[data-gallery-stage]{background-color:var(--bk-surface)}
[data-section-type="pdp_gallery"] img${CUT_OUT}{mix-blend-mode:multiply;padding:4%}
/* A shop's own photo is a plate of its own: the double rim goes round it, and slides with it. */
[data-gallery-stage]>div>div:has(img:not(${CUT_OUT})){border-radius:var(--t2-stage)}
[data-gallery-stage]>div>div:has(img:not(${CUT_OUT}))::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 4px var(--bk-primary),inset 0 0 0 6.5px var(--bk-surface);pointer-events:none}
:is([data-section-type="cart_line_items"],[data-section-type="cart_summary"],[data-section-type="checkout_form"],[data-section-type="checkout_order_summary"]) :not(h1,h2,[class*="material"]){font-family:var(--bk-font-body)!important}
[data-section-type="accordion_richtext"] button{font-family:var(--bk-font-body)!important}
:is([data-buy-button],[data-buy-bar]) button{box-shadow:inset 0 0 0 4px var(--bk-primary),inset 0 0 0 5.5px color-mix(in srgb,var(--bk-on-primary) 70%,transparent)}
${PRODUCT_PAGE_CSS}
:is([data-section-type="checkout_form"],[data-section-type="order_tracker"]) :is(input:not([type=radio],[type=checkbox]),select,textarea){background-color:color-mix(in srgb,var(--bk-surface) 40%,white)!important}
`;
