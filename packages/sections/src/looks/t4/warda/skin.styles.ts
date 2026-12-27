import { FIXED_CORNERS, ORDER_SHEET, RTL } from "../shell/base.styles";
import { PDP } from "../shell/product-page.styles";

// Photos keep their own coloured ground, so nothing frames them; the gift
// button is the ribbon. The Latin face draws old-style figures, which make a
// price hard to read, unless it is told otherwise.
const S = "[data-store-root]:has(.t4w-head)";

export const WARDA_SKIN_CSS = `
${S}{--t4-head:700;--t4-marked:1.4}
${S},${S} :is(button,input,select,textarea){font-variant-numeric:lining-nums}
${S} .tabular-nums{font-variant-numeric:lining-nums tabular-nums}
${S} [data-brand-story=plain]>div:has(>img){aspect-ratio:1;background:none;overflow:visible}
${S} [data-brand-story=plain]>div:has(>img)>img{object-fit:contain;filter:drop-shadow(0 1.4rem 1.2rem color-mix(in srgb,var(--bk-dark) 32%,transparent))}
${S}{--t4-photo:.75}
${S} .bento-card{box-shadow:none!important}
${S} :is(a,button,input,select,[data-address] span){--bk-radius-pill:0px}
${S} [data-section-type=pdp_gallery] section{padding:0}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_gallery]{--t4-blank:var(--bk-accent)}
${S} [data-section-type=pdp_add_to_cart] :is(button,div){border-radius:0!important}
${S}${ORDER_SHEET},${S}${ORDER_SHEET} .rounded-3xl,${S} ${FIXED_CORNERS}{border-radius:0}
${S} :is([data-catalog-rail],[data-variant-picker]) button{border-radius:0!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:700;--t4-name:clamp(2.3rem,10.5vw,3.75rem);line-height:1.45}
${S} [data-gift-teaser]{padding:3.5rem 0 0!important}
${S} [data-gift-teaser]>div{border-radius:0!important;max-width:none!important;min-height:21rem!important;padding:3rem 1.25rem!important;background:var(--bk-accent)!important;color:var(--bk-words-on-accent)!important}
${S} [data-gift-teaser] h3{font-size:clamp(2.9rem,13.5vw,6rem);line-height:1.3}
${S} [data-gift-teaser] h3+p{font-size:1.0625rem;max-width:19rem;line-height:1.8}
${S} [data-gift-teaser] button{background:var(--bk-primary)!important;color:var(--bk-on-primary);min-height:3rem;height:auto;padding-inline:1.5rem;font-size:1.0625rem;border-radius:0}
${S} [data-gift-teaser] [data-gc=float]{width:min(56vw,21rem)!important;height:min(38vw,13.5rem)!important;border-radius:0!important;bottom:-1rem!important;background:var(--bk-surface-alt)!important;color:var(--bk-ink);font-size:clamp(1.15rem,5vw,1.9rem)!important;line-height:1.7!important;padding:1.35rem 1.25rem!important}
${S} [data-gift-teaser] [data-gc=float]>span:first-child{border-radius:0!important}
${S} [data-gift-cta]:has(button:disabled){display:none}
${S} [data-gift-cta] button{border-radius:0!important;height:auto!important;min-height:3.9rem;padding:.6rem 1rem!important;background:var(--bk-secondary)!important;color:var(--bk-words-on-secondary)!important}
@media (min-width:900px){${S} [data-gift-teaser]>div{min-height:27rem!important;padding:5rem max(2.5rem,calc((100% - 72rem)/2))!important}${S} [data-gift-teaser] [data-gc=float]{inset-inline-end:max(4rem,calc((100% - 66rem)/2))!important}}
/* a wide screen sets it like a card: the name, the flowers, the order. The
   name comes after the flowers in the page, so it goes back up beside them */
@media (min-width:1200px){
${S}{--t4-room:63rem}
${S}${PDP}{grid-auto-flow:dense;grid-template-columns:[full-start] minmax(2.5rem,1fr) [name-start] minmax(0,21rem) [name-end] 3.5rem [photo-start] minmax(0,36rem) [photo-end] 3.5rem [side-start] minmax(0,21rem) [side-end] minmax(2.5rem,1fr) [full-end]}
${S}${PDP}${RTL}{grid-template-columns:[full-start] minmax(2.5rem,1fr) [side-start] minmax(0,21rem) [side-end] 3.5rem [photo-start] minmax(0,36rem) [photo-end] 3.5rem [name-start] minmax(0,21rem) [name-end] minmax(2.5rem,1fr) [full-end]}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){grid-column:name;grid-row:span 60;align-self:center;padding:0}
${S}${PDP}>main>div:has(>[data-section-type=pdp_gallery]){padding-block:1rem 0}
${S}${PDP}>main>div:has(>[data-section-type=pdp_variants]){padding-top:clamp(2rem,22svh,13rem)}
${S} [data-section-type=pdp_info_block] h1{--t4-name:4.75rem;line-height:1.35}
}
`;
