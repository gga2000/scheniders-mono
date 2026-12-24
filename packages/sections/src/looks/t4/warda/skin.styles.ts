// Photos keep their own coloured ground, so nothing frames them; the gift
// button is the ribbon.
const S = "[data-store-root]:has(.t4w-head)";

export const WARDA_SKIN_CSS = `
${S}{--t4-photo:.75}
${S} .bento-card{box-shadow:none!important}
${S} [data-section-type=pdp_gallery] section{padding:0}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_add_to_cart] :is(button,div){border-radius:0!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:700;font-size:clamp(2.3rem,10.5vw,3.75rem);line-height:1.45}
${S} [data-gift-teaser]{padding:3.5rem 0 0!important}
${S} [data-gift-teaser]>div{border-radius:0!important;max-width:none!important;min-height:21rem!important;padding:3rem 1.25rem!important;background:var(--bk-accent)!important;color:var(--bk-on-accent)!important}
${S} [data-gift-teaser] h3{font-size:clamp(2.9rem,13.5vw,6rem);line-height:1.3}
${S} [data-gift-teaser] h3+p{font-size:1.0625rem;max-width:19rem;line-height:1.8}
${S} [data-gift-teaser] button{background:var(--bk-primary)!important;color:var(--bk-on-primary);min-height:3rem;height:auto;padding-inline:1.5rem;font-size:1.0625rem;border-radius:0}
${S} [data-gift-teaser] [data-gc=float]{width:min(56vw,21rem)!important;height:min(38vw,13.5rem)!important;border-radius:0!important;bottom:-1rem!important;background:var(--bk-surface-alt)!important;color:var(--bk-ink);font-size:clamp(1.15rem,5vw,1.9rem)!important;line-height:1.7!important;padding:1.35rem 1.25rem!important}
${S} [data-gift-teaser] [data-gc=float]>span:first-child{border-radius:0!important}
${S} [data-gift-cta] button{border-radius:0!important;background:var(--bk-secondary)!important;color:var(--bk-on-secondary)!important}
@media (min-width:900px){${S} [data-gift-teaser]>div{min-height:27rem!important;padding:5rem max(2.5rem,calc((100% - 72rem)/2))!important}${S} [data-gift-teaser] [data-gc=float]{inset-inline-end:max(4rem,calc((100% - 66rem)/2))!important}}
`;
