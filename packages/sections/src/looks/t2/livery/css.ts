// Livery's page-wide skin: open sky, two racing stripes and the number plate.

import { CUT_OUT, PRODUCT_PAGE_CSS } from "../page-skin";

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const LIVERY_PARTS = `
.lv-stripes{background:linear-gradient(90deg,var(--bk-secondary) 0 40%,transparent 40% 60%,var(--bk-secondary) 60%);rotate:22deg}
.lv-plate{background:var(--bk-surface-alt);border-radius:10px;box-shadow:0 0 0 2.5px var(--bk-ink),0 6px 14px -6px rgb(0 0 0/.45)}
.lv-sign{box-shadow:inset 0 0 0 4px var(--bk-success),inset 0 0 0 6px currentColor}
.lv-road{background:var(--bk-ink);clip-path:polygon(0 0,100% 0,100% 100%,0 100%)}
.lv-dash{background:repeating-linear-gradient(90deg,var(--bk-surface-alt) 0 46px,transparent 46px 92px)}
@keyframes lv-in{from{transform:translateX(var(--from,60%));opacity:0}to{transform:none;opacity:1}}
@keyframes lv-drive{from{transform:translateX(0)}to{transform:translateX(92px)}}
@keyframes lv-zoom{from{transform:scale(1.14)}to{transform:none}}
@media (prefers-reduced-motion:no-preference){
.lv-in{animation:lv-in .8s cubic-bezier(.16,.9,.25,1) both}
.lv-zoom{transform-origin:50% 75%;animation:lv-zoom 1.6s cubic-bezier(.16,.9,.25,1) both}
.lv-drive{animation:lv-drive 1.4s linear infinite}
@supports (animation-timeline:view()){
.lv-pass{animation:lv-in linear both;animation-timeline:view(block);animation-range:entry 0% entry 75%}
}}
`;

/** The rest of the page, only in a store that wears this look. */
export const LIVERY_CSS = `
[data-store-root]{--t2-corner:16px;--t2-button:16px;--t2-pick:12px;--t2-card:16px;--t2-tile:var(--bk-surface-alt);--t2-edge:var(--bk-ink);--t2-picked:var(--bk-primary);--t2-picked-edge:var(--bk-ink);--t2-on-picked:var(--bk-on-primary);--t2-stage:28px;--t2-thumb:14px;--t2-top:6rem}
:has(>[data-section-type="shop_promises"]:last-child)+[data-section-type="site_footer"]>footer{margin-top:0}
[data-store-root]{background:var(--bk-surface)}
[data-pdp-info-plain] h1{font-size:clamp(36px,11vw,68px);line-height:1.12;font-weight:900}
[data-pdp-info-plain] h1+div>bdi{font-size:clamp(28px,7.5vw,42px);font-weight:900}
[data-section-type="pdp_gallery"] img${CUT_OUT}{mix-blend-mode:multiply}
${PRODUCT_PAGE_CSS}
`;
