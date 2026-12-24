import { PDP, photoToEdge } from "../shell/product-page.styles";

// The header floats over whatever comes first, so the page's ground shows
// around it. On a product's page its photo fills the top of the screen; the
// forms sit on pale round panels.
const S = "[data-store-root]:has(.t4m-head)";

export const SELLA_SKIN_CSS = `
${S}{--t4-head:900}
${S} [data-section-type=site_header]{background:none!important}
${S} .bento-card,${S} main button{box-shadow:none!important}
${S} [data-section-type=cart_line_items] .bento-card,${S} [data-section-type=cart_summary] .bento-card,${S} [data-section-type=checkout_order_summary] .bento-card{border-radius:1.75rem!important}
${S} [data-brand-story=plain]>div:has(>img){border-radius:1.9rem!important}
@media (max-width:899px){${S} [data-brand-story=plain]>div:has(>img){margin-inline:-.25rem}}
${S} [data-section-type=pdp_gallery] section{padding:0}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0 0 2.25rem 2.25rem!important;background:none!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:900;font-size:clamp(2.4rem,11vw,3.5rem);line-height:1.2}
${S} [data-section-type=pdp_info_block] bdi{font-family:var(--bk-font-display);font-weight:900}
${S} [data-section-type=pdp_add_to_cart] button{border-color:transparent!important}
${S} [data-catalog-rail] button{border-radius:9rem!important}
@media (max-width:1023px){${S}:has([data-section-type=pdp_info_block]) :is(div:has(>[data-section-type=pdp_gallery])){margin-top:-4.2rem}}
@media (min-width:1024px){
${photoToEdge(S)}
${S}${PDP}>main>div:has(>[data-section-type=pdp_gallery]){margin-top:-5.25rem}
${S} [data-section-type=pdp_gallery] .bento-card{border-radius:0!important;max-width:none!important;aspect-ratio:auto!important;height:min(100svh,60rem)}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(3rem,13svh,8rem)}
${S} [data-section-type=pdp_info_block] h1{font-size:4rem;line-height:1.15}
}
`;
