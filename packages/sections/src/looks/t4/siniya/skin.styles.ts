import { ORDER, ORDER_SHEET, RTL } from "../shell/base.styles";
import { SHELVES } from "../shell/finding.styles";
import { PDP, photoToEdge } from "../shell/product-page.styles";
import { titleLines } from "../shell/title-size";

// The product page serves the sweet on its plate; the forms are plain and
// round on the same cloth. A page without sections starts below the syrup,
// and what can be tapped on it lies on a paler cloth. On a computer the sum
// stands beside the cart, so both start below the longest drip.
const S = "[data-store-root]:has(.t4s-head)";

// What a page may open with right under the header: a photo or a colour that
// fills the screen, with its words lower than the longest drip, and the pages
// that have their own room below. Whatever else a shop puts first starts under
// the syrup, or the syrup would run over its title.
const HAS_ITS_ROOM = [
  "[data-section-type^=hero_]:not([data-section-type=hero_color_block])",
  ...[
    "sweet_tray_hero", "drip_band", "room_walk", "market_aisles", "photo_passage", "image_gallery",
    "pdp_gallery", "pdp_direct_order", "product_stage", "product_scene",
    "cart_line_items", "checkout_form", "order_tracker", "order_confirmation", "policy_content", "faq_contact_split", "brand_story",
  ].map((type) => `[data-section-type=${type}]`),
].join();
const FIRST = `${S}>main>div:first-of-type:has(>[data-section-type])`;
const UNDER_THE_SYRUP = `${FIRST}:not(:has(>:is(${HAS_ITS_ROOM}),.t4s-heading))`;

export const SINIYA_SKIN_CSS = `
${S}{--t4-head:800;--t4-marked:1.35;--t4-corner:50%;--t4-blank-shape:1}
${S} ${SHELVES} li>a>span{text-align:center}
${S} ${SHELVES} li .tabular-nums{justify-content:center}
${S} [data-brand-story=plain]>div:has(>img){aspect-ratio:1;border-radius:50%!important;box-shadow:0 2.2rem 2.6rem -1.8rem color-mix(in srgb,var(--bk-dark) 70%,transparent)}
${S} [data-brand-story=plain]>div:has(>img)>img{scale:1.045}
${S} :is(.bento-card,[data-catalog-rail] button,[data-catalog-sort],[data-catalog-filter-open],[data-section-type=pdp_add_to_cart] button){border-color:transparent!important}
${S}>main>:first-child:not(:empty,.sr-only,:has([data-section-type])){padding-top:3.75rem}
${UNDER_THE_SYRUP}{padding-top:3.1rem}
@media (min-width:900px){${UNDER_THE_SYRUP}{padding-top:4.9rem}}
${S} [data-section-type=sticky_cta_bar] a.text-bk-success{color:color-mix(in srgb,var(--bk-success-text) 62%,var(--bk-ink))}
${S}${ORDER} button.bg-bk-surface,${S}${ORDER_SHEET} button.bg-bk-surface{background-color:var(--bk-surface-alt)}
${S} [data-section-type=pdp_gallery] section{padding:4.25rem 1.25rem .5rem}
${S} [data-section-type=pdp_gallery] .bento-card{border-radius:50%!important;border:0!important;aspect-ratio:1!important;box-shadow:0 2.2rem 2.6rem -1.8rem color-mix(in srgb,var(--bk-dark) 70%,transparent)!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important;scale:1.045}
@media (max-width:1023px){${S} [data-section-type=pdp_gallery] .bento-card:has(>[data-name-letter]){max-width:min(58vw,19rem)}${S} [data-section-type=pdp_gallery]:not(:has(.bento-card)){padding-top:3.5rem}}
${S} [data-section-type=pdp_gallery] [data-clip-badge]{right:auto;left:50%;translate:-50%;bottom:1.25rem}
${S} [data-section-type=pdp_info_block] h1{font-weight:800;--t4-name:clamp(2.4rem,11vw,3.75rem);line-height:${titleLines(1.12)}}
${S} [data-section-type=pdp_info_block] section>div{text-align:center}
${S} [data-section-type=pdp_info_block] section>div>div{justify-content:center}
${S} [data-section-type=pdp_gallery] .bento-card+div{justify-content:safe center}
${S} [data-variant-picker] :is(p,div){justify-content:center;text-align:center}
${S} [data-choose-first]{text-align:center}
${S} :is([data-section-type=cart_line_items],[data-section-type=checkout_form],[data-section-type=order_tracker],[data-section-type=order_confirmation],[data-section-type=policy_content],[data-section-type=faq_contact_split],[data-section-type=brand_story]):first-of-type{padding-top:3rem}
${S} [data-section-type=order_timeline] h2{font-weight:800!important;font-size:clamp(3rem,14vw,5.5rem)!important;line-height:${titleLines(1.15)}!important;margin-bottom:1.5rem}
${S} .t4s-grid-box{padding-top:1.75rem}
${UNDER_THE_SYRUP} .t4s-grid-box{padding-top:0}
@media (min-width:1024px){
${photoToEdge(S)}
${S}${PDP}>main>div:has(>[data-section-type=pdp_gallery]){overflow:clip}
${S} [data-section-type=pdp_gallery] section{padding:3.25rem 0 3.5rem}
${S}${PDP} [data-section-type=pdp_gallery] .bento-card{max-width:none;width:clamp(34rem,calc(100svh - 7rem),50rem);margin-inline:-9rem 0}
${S}${PDP}${RTL} [data-section-type=pdp_gallery] .bento-card{margin-inline:auto -9rem}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(5rem,20svh,11rem)}
${S} [data-section-type=pdp_info_block] h1{--t4-name:4.5rem;line-height:${titleLines(1.1)}}
${S} :is([data-section-type=cart_line_items],[data-section-type=checkout_form]):first-of-type{padding-top:4.5rem}
${S}>main>div:has(>:is([data-section-type=cart_summary],[data-section-type=checkout_order_summary])){margin-top:4.5rem}
${S}>main>:first-child:not(:empty,.sr-only,:has([data-section-type])){padding-top:5.5rem}
${FIRST}:has(>[data-section-type=pdp_direct_order]){padding-top:4.9rem}
${FIRST}:has(>[data-section-type=product_stage]):not(:has(.sunlit)){padding-top:1.5rem}
}
/* the tray is turned a little as the page goes down, as a hand would */
@supports (animation-timeline:scroll()){@media (prefers-reduced-motion:no-preference){
${S} [data-section-type=pdp_gallery] .bento-card img{animation:t4s-turn linear both;animation-timeline:scroll();animation-range:0 110vh}
${S} .t4s-head::after{transform-origin:50% 0;animation:t4s-draw linear both;animation-timeline:scroll();animation-range:0 16rem}
[data-bk-motion=reduce] :is([data-section-type=pdp_gallery] .bento-card img,.t4s-head::after){animation:none}
}}
@keyframes t4s-turn{to{rotate:48deg}}
@keyframes t4s-draw{to{transform:scaleY(.42)}}
`;
