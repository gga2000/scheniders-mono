// The product page is one item on the counter with its label; the forms
// are plain white paper.
const S = "[data-store-root]:has(.t4m-head)";

export const SELLA_SKIN_CSS = `
${S} .bento-card,${S} main button{box-shadow:none!important}
${S} [data-section-type=pdp_gallery] section{padding:0}
@media (max-width:899px){${S} [data-section-type=pdp_gallery] section{border-bottom:.65rem solid var(--bk-surface-alt)}}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0!important;background:var(--bk-surface)!important;max-width:26rem}
${S} [data-section-type=pdp_info_block] h1{font-weight:800;font-size:clamp(1.7rem,7.4vw,2.5rem)}
${S} [data-section-type=pdp_info_block] bdi{background:var(--bk-secondary);color:var(--bk-on-secondary);font-family:var(--bk-font-display);font-weight:800;padding:.15rem .7rem;border-radius:.25rem}
${S} [data-section-type=pdp_add_to_cart] button{border-color:transparent!important}
${S} [data-catalog-rail] button{border-radius:.65rem!important}
`;
