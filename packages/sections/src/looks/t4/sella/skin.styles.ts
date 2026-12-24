import { PDP, photoToEdge } from "../shell/product-page.styles";
import { SHELF_EDGE, SHELF_WALL } from "./market-shelves.styles";

// The product page is one item on the counter with its label; the forms
// are plain white paper.
const S = "[data-store-root]:has(.t4m-head)";

export const SELLA_SKIN_CSS = `
${S}{--t4-head:900}
@media (max-width:899px){${S} [data-brand-story=plain]>div:has(>img){margin-inline:-1rem;border-radius:0!important}}
${S} .bento-card,${S} main button{box-shadow:none!important}
${S} [data-section-type=pdp_gallery] section{padding:.5rem 0 0;background:${SHELF_WALL}}
${S} [data-section-type=pdp_gallery] section::after{content:"";display:block;height:1.5rem;background:${SHELF_EDGE};box-shadow:0 .5rem .6rem -.3rem color-mix(in srgb,var(--bk-ink) 30%,transparent)}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0!important;background:none!important;max-width:26rem}
${S} [data-section-type=pdp_gallery] .bento-card img{mix-blend-mode:multiply;filter:brightness(1.06);object-position:50% 100%}
${S} [data-section-type=pdp_info_block] h1{font-weight:800;font-size:clamp(1.7rem,7.4vw,2.5rem)}
${S} [data-section-type=pdp_info_block] bdi{background:var(--bk-secondary);color:var(--bk-on-secondary);font-family:var(--bk-font-display);font-weight:800;padding:.15rem .7rem;border-radius:.25rem}
${S} [data-section-type=pdp_add_to_cart] button{border-color:transparent!important}
${S} [data-catalog-rail] button{border-radius:.65rem!important}
@media (min-width:1024px){
${photoToEdge(S)}
${S} [data-section-type=pdp_gallery] section{padding-top:3rem}
${S} [data-section-type=pdp_gallery] section::after{height:2.75rem}
${S}${PDP} [data-section-type=pdp_gallery] .bento-card{max-width:min(38rem,calc(100svh - 17rem))}
${S}${PDP}>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(3rem,13svh,8rem)}
${S} [data-section-type=pdp_info_block] h1{font-size:3.25rem;line-height:1.25}
}
`;
