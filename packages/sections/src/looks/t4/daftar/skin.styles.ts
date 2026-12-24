import { SQUARES, TORN } from "./styles";

// Every page is squared paper; the product's photo is taped onto it.
const S = "[data-store-root]:has(.t4n-head)";

export const DAFTAR_SKIN_CSS = `
${S}{--t4-head:800}
${S} [data-brand-story=plain]>div:has(>img){aspect-ratio:4/5;margin:1rem;border:.6rem solid var(--bk-surface);border-radius:0!important;rotate:1.6deg;box-shadow:0 0 0 1px var(--bk-surface-alt),0 1.4rem 2rem -1.2rem color-mix(in srgb,var(--bk-ink) 55%,transparent)}
${S}{--t4-photo:.75}
${S}{background:${SQUARES},var(--bk-surface)!important}
${S} .bento-card{box-shadow:none!important}
${S} [data-catalog-rail] button{border-radius:.35rem!important}
${S} [data-section-type=pdp_gallery] section{padding:2.5rem 2rem .5rem}
${S} [data-section-type=pdp_gallery] .bento-card{border:.6rem solid var(--bk-surface)!important;border-radius:0!important;background:var(--bk-surface)!important;rotate:-1.2deg;box-shadow:0 0 0 1px var(--bk-surface-alt),0 1.4rem 2rem -1.2rem color-mix(in srgb,var(--bk-ink) 55%,transparent)!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:800;font-size:clamp(2.2rem,10vw,3.5rem);line-height:1.2}
${S} [data-section-type=pdp_gallery] section{position:relative}
${S} [data-section-type=pdp_gallery] section::before{content:"";position:absolute;z-index:1;top:1.6rem;left:50%;width:7rem;height:2rem;translate:-50% 0;rotate:-4deg;background:color-mix(in srgb,var(--bk-accent) 86%,transparent);clip-path:${TORN};pointer-events:none}
@media (min-width:1024px){${S} [data-section-type=pdp_info_block] h1{font-size:4.25rem}${S} [data-section-type=pdp_gallery] section::before{width:9rem;height:2.4rem}}
`;
