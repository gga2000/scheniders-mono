// Night desk's page-wide skin: a dark room and one line of light. `.nd-beam`
// is that line, the only glow on the page. The light is the main colour made
// readable on the dark, so a black or navy brand still has one.

import { PRODUCT_PAGE_CSS } from "../page-skin";

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const NIGHT_PARTS = `
.nd-beam{background:var(--bk-primary-text);box-shadow:0 0 28px 3px color-mix(in srgb,var(--bk-primary-text) 62%,transparent)}
.nd-shade{background:linear-gradient(to top,var(--bk-surface) 0%,color-mix(in srgb,var(--bk-surface) 55%,transparent) 26%,transparent 52%)}
/* Over a photo that was not taken in the dark: words stay readable on white too. */
.nd-shade-own{background:linear-gradient(to top,var(--bk-surface) 0%,color-mix(in srgb,var(--bk-surface) 91%,transparent) 26%,color-mix(in srgb,var(--bk-surface) 36%,transparent) 40%,transparent 56%)}
.nd-shade-top{background:linear-gradient(to bottom,color-mix(in srgb,var(--bk-surface) 88%,transparent) 0%,color-mix(in srgb,var(--bk-surface) 62%,transparent) 42%,transparent 72%)}
@keyframes nd-on{0%{opacity:0}8%{opacity:.55}13%{opacity:.08}24%{opacity:.8}30%{opacity:.35}52%{opacity:1}100%{opacity:1}}
@keyframes nd-up{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
@keyframes nd-grow{from{transform:scaleY(0)}to{transform:none}}
@media (prefers-reduced-motion:no-preference){
.nd-on{animation:nd-on 1.5s linear both}
.nd-up{animation:nd-up .8s cubic-bezier(.2,.8,.2,1) .7s both}
@supports (animation-timeline:view()){
.nd-grow{transform-origin:top;animation:nd-grow linear both;animation-timeline:view();animation-range:entry 10% cover 40%}
.nd-lit{animation:nd-lit linear both;animation-timeline:view();animation-range:entry 0% entry 95%}
@keyframes nd-lit{from{filter:brightness(.25) saturate(.6)}to{filter:none}}
}}
`;

/** The rest of the page, only in a store that wears this look. */
export const NIGHT_CSS = `
[data-store-root]{--t2-corner:0px;--t2-button:0px;--t2-pick:0px;--t2-card:0px;--t2-tile:transparent;--t2-edge:color-mix(in srgb,var(--bk-ink) 32%,transparent);--t2-picked:var(--bk-ink);--t2-on-picked:var(--bk-surface);--t2-stage:0px;--t2-thumb:0px;--t2-top:5.5rem}
[data-store-root]{background:var(--bk-surface);color-scheme:dark}
/* A main colour as dark as the room (black, navy): its buttons keep an edge of light. */
[data-store-root] :is(a,button).bg-bk-primary{outline:1.5px solid var(--bk-primary-text);outline-offset:-1.5px}
[data-section-type="pdp_gallery"] section{padding:0}
[data-section-type="pdp_gallery"] section>div{max-width:none;border-radius:0}
[data-gallery-thumbs]{padding-inline:16px}
[data-pdp-info-plain] h1{font-size:clamp(34px,10vw,58px);line-height:1.2;font-weight:700}
[data-pdp-info-plain] h1+div>bdi{font-size:clamp(28px,7vw,40px);font-weight:600;color:var(--bk-primary-text)}
[data-buy-button] button{box-shadow:0 0 44px color-mix(in srgb,var(--bk-primary) 35%,transparent)}
${PRODUCT_PAGE_CSS}
`;
