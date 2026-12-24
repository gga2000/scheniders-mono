import { RTL } from "../shell/base.styles";
import { PDP, photoToEdge } from "../shell/product-page.styles";

// The product page, the cart and the order form in the same house: flat
// walls, thin rules, no boxes and one solid button.
const S = "[data-store-root]:has(.t4d-head)";

export const DAR_SKIN_CSS = `
${S}{--t4-head:300}
${S} [data-brand-story=plain]>div:has(>img){aspect-ratio:4/5;margin-inline:-1rem;border-radius:0!important}
@media (min-width:900px){${S} [data-section-type=brand_story] section{padding:0;max-width:none}${S} [data-section-type=brand_story] [data-brand-story=plain]{max-width:none;gap:0;padding:0}${S} [data-brand-story=plain]>div:first-child{padding-inline:max(2.5rem,12%)}${S} [data-brand-story=plain]>div:has(>img){aspect-ratio:auto;height:calc(100svh - 4.5rem);margin:0}}
${S} :is(.bento-card,input,textarea,select,[data-catalog-rail] button){border-radius:0!important;box-shadow:none!important}
${S} button.border,${S} .t4d-grid-box .border{border-radius:0!important}
${S} [data-section-type=pdp_add_to_cart] button{border-color:transparent!important;font-weight:500!important}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:400}
${S} [data-section-type=pdp_info_block] p{color:var(--bk-ink-soft)}
${S} [data-catalog-grid]>:not(.t4d-grid){margin-inline:1rem}
${S} [data-catalog-rail] button[aria-pressed=true]{background:none!important;color:var(--bk-ink)!important;border-color:var(--bk-ink)!important;box-shadow:inset 0 -2px var(--bk-ink)!important}
@media (max-width:899px){${S} [data-section-type=pdp_gallery] section{padding:0}${S} [data-section-type=pdp_gallery] .bento-card{max-width:none}}
@media (min-width:900px){${S} [data-catalog-grid]>:not(.t4d-grid){margin-inline:2.5rem}}
@media (min-width:1024px){
${S}${PDP}{grid-template-columns:[full-start] minmax(0,1fr) [photo-start] minmax(0,46rem) [photo-end] 5rem [side-start] minmax(0,25rem) [side-end] minmax(2.5rem,1fr) [full-end]}
${S}${PDP}${RTL}{grid-template-columns:[full-start] minmax(2.5rem,1fr) [side-start] minmax(0,25rem) [side-end] 5rem [photo-start] minmax(0,46rem) [photo-end] minmax(0,1fr) [full-end]}
${photoToEdge(S)}
${S} [data-section-type=pdp_gallery] section{padding:0}
${S}${PDP} [data-section-type=pdp_gallery] .bento-card{max-width:none;aspect-ratio:auto;height:max(34rem,calc(100svh - 4.5rem))}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important;object-position:50% 72%}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(3rem,20svh,12rem)}
${S} [data-section-type=pdp_info_block] h1{font-weight:300;font-size:3.5rem;line-height:1.3}
}
`;
