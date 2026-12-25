// Volt's page-wide skin: silver ground, every part of the page a tile. The
// shared product, cart and order sections keep their markup; only their
// surfaces change, and only inside a store that wears this look.

import { PRODUCT_PAGE_CSS } from "../page-skin";

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const VOLT_PARTS = `
@keyframes volt-in{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
@keyframes volt-photo{from{transform:scale(1.08)}to{transform:none}}
@media (prefers-reduced-motion:no-preference){
.volt-in{animation:volt-in .7s cubic-bezier(.2,.8,.2,1) both}
.volt-photo{animation:volt-photo 1.2s cubic-bezier(.2,.8,.2,1) both}
@supports (animation-timeline:view()){
.volt-rise{animation:volt-in linear both;animation-timeline:view();animation-range:entry 0% entry 45%}
}}
/* The row of categories runs to the window's edge, and this box stands closer to it than others do. */
@media (max-width:639.98px){.volt-box [data-catalog-rail]{margin-inline:-.5rem;padding-inline:.5rem}}
.volt-track{scrollbar-width:none}.volt-track::-webkit-scrollbar{display:none}
`;

/** The rest of the page, only in a store that wears this look. */
export const VOLT_CSS = `
[data-store-root]{--t2-corner:20px;--t2-button:22px;--t2-pick:18px;--t2-card:22px;--t2-tile:var(--bk-surface-alt);--t2-edge:color-mix(in srgb,var(--bk-ink) 9%,transparent);--t2-picked:var(--bk-ink);--t2-on-picked:var(--bk-surface);--t2-stage:28px;--t2-thumb:16px;--t2-top:5.25rem}
[data-store-root]{background:var(--bk-surface)}
[data-section-type="pdp_gallery"] section{padding:0 8px}
[data-section-type="pdp_gallery"] section>div{max-width:none}
[data-pdp-info-plain] h1{font-size:clamp(28px,8vw,44px);line-height:1.3;font-weight:700}
[data-pdp-info-plain] h1+div{margin-top:.5rem}
[data-pdp-info-plain] h1+div>bdi{font-size:clamp(34px,9vw,52px);font-weight:700}
[data-section-type="trust_strip"] li,[data-section-type="cart_line_items"] article{border-radius:20px}
${PRODUCT_PAGE_CSS}
`;
