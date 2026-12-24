import { PDP, photoToEdge } from "../shell/product-page.styles";

// A product's photo runs edge to edge on its own colour, straight out of the
// lilac header; the forms sit on pale lilac.
const S = "[data-store-root]:has(.t4n-head)";

export const DAFTAR_SKIN_CSS = `
${S}{--t4-head:900}
${S} .bento-card,${S} main button{box-shadow:none!important}
${S} :is([data-brand-story=plain],[data-section-type=faq_contact_split],[data-section-type=policy_content],[data-section-type=order_tracker],[data-section-type=cart_line_items]) h1{color:var(--bk-primary)}
${S} [data-brand-story=plain]>div:has(>img){border-radius:.4rem!important}
${S} [data-section-type=pdp_gallery] section{padding:0}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0!important;background:none!important;aspect-ratio:4/5!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:900;font-size:clamp(2.6rem,12vw,3.75rem);line-height:1.25;color:var(--bk-primary)}
${S} [data-section-type=pdp_info_block] bdi{font-family:var(--bk-font-display);font-weight:900}
@media (min-width:1024px){
${photoToEdge(S)}
${S} [data-section-type=pdp_gallery] .bento-card{max-width:none!important;aspect-ratio:auto!important;height:min(calc(100svh - 5rem),58rem)}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(2.5rem,11svh,7rem)}
${S} [data-section-type=pdp_info_block] h1{font-size:4.5rem;line-height:1.2}
}
`;
