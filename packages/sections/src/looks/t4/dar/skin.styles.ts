import { FIXED_CORNERS, ORDER, ORDER_SHEET, RTL } from "../shell/base.styles";
import { PDP, photoToEdge } from "../shell/product-page.styles";
import { titleLines } from "../shell/title-size";

// The product page, the cart and the order form in the same house: flat
// walls, thin rules, no boxes and one solid button.
const S = "[data-store-root]:has(.t4d-head)";

// The look's letters are drawn small and set close: the big ones get air
// between words, and where the shared pages set them at reading size they
// are a step larger.
const LETTERS = `
${S} :is(h1,h2,h3,[data-catalog-search],.t4d-mark,.t4-menu-cats,.t4-menu-name,.t4d-foot-in>p,.t4d-st-lead,.t4rf-verdict,.font-bk-display,.font-display){word-spacing:.11em}
${S} :is([data-section-type=cart_summary],[data-section-type=checkout_order_summary],[data-section-type=checkout_form]) :is(h1,h2){font-size:clamp(2.1rem,9vw,2.6rem);line-height:${titleLines(1.2)}}
${S} :is([data-section-type=pdp_add_to_cart],[data-section-type=checkout_form],[data-section-type=cart_summary],[data-section-type=sticky_cta_bar],[data-brand-story=plain]) :is(button,a):is(.font-display,.font-bk-display),${S} [data-section-type=checkout_form] button .font-bk-display,${S}${ORDER} :is(h2,button .font-bk-display),${S}${ORDER_SHEET} :is(h2,button .font-bk-display){font-size:1.3rem;line-height:1.3}
${S}${ORDER} [role=status].font-bk-display{font-size:2rem}
`;

export const DAR_SKIN_CSS = `${LETTERS}${S}{--t4-head:700;--t4-find:transparent;--t4-find-line:2px;--t4-find-in:0rem}
${S} [data-brand-story=plain]>div:has(>img){aspect-ratio:4/5;margin-inline:-1rem;border-radius:0!important}
@media (min-width:900px){${S} [data-section-type=brand_story] section{padding:0;max-width:none}${S} [data-section-type=brand_story] [data-brand-story=plain]{max-width:none;gap:0;padding:0}${S} [data-brand-story=plain]>div:first-child{padding-inline:max(2.5rem,12%)}${S} [data-brand-story=plain]>div:has(>img){aspect-ratio:auto;height:calc(100svh - 4.5rem);margin:0}}
${S} :is(.bento-card,input,textarea,select,[data-catalog-rail] button){border-radius:0!important;box-shadow:none!important}
${S} :is(a,button,select,[data-address] span){--bk-radius-pill:0px}
${S} button.border,${S} .t4d-grid-box .border{border-radius:0!important}
${S}${ORDER_SHEET},${S}${ORDER_SHEET} .rounded-3xl,${S} ${FIXED_CORNERS}{border-radius:0}
${S} [data-section-type=pdp_add_to_cart] button{border-color:transparent!important;font-weight:700!important}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;background:none!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:700;--t4-name:clamp(2.6rem,12vw,3.75rem);line-height:${titleLines(1.15)}}
${S} :is([data-brand-story=plain],[data-section-type=faq_contact_split],[data-section-type=policy_content],[data-section-type=order_tracker],[data-section-type=cart_line_items]) h1{font-size:clamp(3.2rem,15vw,6.5rem);line-height:${titleLines(1.12)}}
${S} [data-section-type=pdp_info_block] p{color:var(--bk-ink-soft)}
${S} [data-catalog-grid]>:not(.t4d-grid){margin-inline:1rem}
${S} [data-catalog-rail] button[aria-pressed=true]{background:none!important;color:var(--bk-ink)!important;border-color:var(--bk-ink)!important;box-shadow:inset 0 -2px var(--bk-ink)!important}
@media (max-width:899px){${S} [data-section-type=pdp_gallery] section{padding:0}${S} [data-section-type=pdp_gallery] .bento-card{max-width:none}}
@media (min-width:900px){${S} [data-catalog-grid]>:not(.t4d-grid){margin-inline:2.5rem}}
@media (min-width:1024px){
${S}{--t4-room:76rem}
${S}${PDP}{grid-template-columns:[full-start] minmax(0,1fr) [photo-start] minmax(0,46rem) [photo-end] 5rem [side-start] minmax(0,25rem) [side-end] minmax(2.5rem,1fr) [full-end]}
${S}${PDP}${RTL}{grid-template-columns:[full-start] minmax(2.5rem,1fr) [side-start] minmax(0,25rem) [side-end] 5rem [photo-start] minmax(0,46rem) [photo-end] minmax(0,1fr) [full-end]}
${photoToEdge(S)}
${S} [data-section-type=pdp_gallery] section{padding:0}
${S}${PDP} [data-section-type=pdp_gallery] .bento-card{max-width:none;aspect-ratio:auto;height:max(34rem,calc(100svh - 4.5rem))}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important;object-position:50% 72%}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(3rem,20svh,12rem)}
${S} [data-section-type=pdp_info_block] h1{--t4-name:4.75rem;line-height:${titleLines(1.12)}}
}
`;
