import { SQUARES } from "./styles";

// Every page is squared paper; the product's photo is taped onto it.
const S = "[data-store-root]:has(.t4n-head)";

export const DAFTAR_SKIN_CSS = `
${S}{--t4-photo:.75}
${S}{background:${SQUARES},var(--bk-surface)!important}
${S} .bento-card{box-shadow:none!important}
${S} [data-section-type=pdp_gallery] section{padding:2.5rem 2rem .5rem}
${S} [data-section-type=pdp_gallery] .bento-card{border:.6rem solid var(--bk-surface)!important;border-radius:0!important;background:var(--bk-surface)!important;rotate:-1.2deg;box-shadow:0 0 0 1px var(--bk-surface-alt),0 1.4rem 2rem -1.2rem color-mix(in srgb,var(--bk-ink) 55%,transparent)!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:800;font-size:clamp(2.2rem,10vw,3.5rem);line-height:1.2}
`;
