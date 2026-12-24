// The product page, the cart and the order form in the same house: flat
// walls, thin rules, no boxes and one solid button.
const S = "[data-store-root]:has(.t4d-head)";

export const DAR_SKIN_CSS = `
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
`;
