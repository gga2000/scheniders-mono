import { ORDER_SHEET, RTL } from "../shell/base.styles";
import { QUESTION_FORM } from "../shell/finding.styles";
import { PDP, photoToEdge } from "../shell/product-page.styles";
import { titleLines } from "../shell/title-size";
import { INK, SHEET, SKY } from "./tones";

// The page is the blue; whatever is filled in or added up lies on it as a
// white sheet. A product's photo runs edge to edge on its own colour.
const S = "[data-store-root]:has(.t4n-head)";

// A category's page opens on its world from the book.
const LIST_CSS = `
${S} [data-section-type=product_grid]:has(.t4n-world){overflow-x:clip}
${S} [data-section-type=product_grid]:has(.t4n-world)>section{padding-top:0}
.t4n-world{position:relative;isolation:isolate;height:84vw;max-height:26rem;margin:0 calc(50% - 50vw) 1.75rem;padding:1.35rem 1.1rem 0!important;background:var(--tone);color:${INK}}
.t4n-world[data-text=light]{color:white}
.t4n-world:has([data-lines="2"]){height:104vw;max-height:31rem}
.t4n-heading.t4n-world h1{font-size:min(15.5vw,7rem,91vw/(var(--ems)*1.07))}
.t4n-world-say{margin:0 0 1.75rem;max-width:34rem;font-size:1.0625rem;line-height:1.75}
.t4n-world img{z-index:-1;object-fit:cover;object-position:50% 100%}
${S} div:has(>[data-catalog-search]){${SHEET};--t4-find:var(--bk-surface)}
${S} [data-catalog-rail] button{font-size:1rem}
${S} :is([data-catalog-rail] button[aria-pressed=false],[data-catalog-sort],[data-catalog-filter-open]){border-color:transparent!important;background-color:var(--bk-surface-alt)!important;color:var(--bk-ink)!important}
${S} [data-catalog-sort]{border-inline-end-width:.8rem!important}
@media (min-width:900px){
.t4n-world,.t4n-world:has([data-lines="2"]){height:min(34vw,62svh);max-height:none;margin-bottom:2.5rem;padding:clamp(1.5rem,4vw,4rem) 2.75rem 0!important}
.t4n-world::after{content:"";position:absolute;z-index:-1;inset-block:0;inset-inline:calc(50% - 4rem);background:linear-gradient(90deg,transparent,color-mix(in srgb,black 34%,transparent) 50%,transparent)}
.t4n-world img{inset-inline-start:50%!important;width:50%!important;object-position:50% 90%}
.t4n-heading.t4n-world h1{font-size:min(10vw,11rem,45vw/(var(--ems)*1.07));max-width:46vw}
.t4n-world-say{margin-bottom:2.5rem;font-size:1.1875rem}
}
`;

const LINES = `${S} [data-section-type=cart_line_items]`;
const SUMS = `${S} :is([data-receipt-soft],[data-recap-style]>div:last-child,[data-section-type=checkout_order_summary] .rounded-bk-card)`;
const FORM = `${S} [data-section-type=checkout_form]`;
const PANELS = `:is(${S}${ORDER_SHEET},${S} ${QUESTION_FORM})`;
const CART_CSS = `
${LINES} ul{border:0;background:none;padding-inline:0}
${LINES} li>div{gap:1rem;padding-block:1rem}
${LINES} li>div>div:first-child{width:5rem;height:6.6rem;border-radius:.9rem}
${LINES} [data-cart-line-name]{font-weight:600;font-size:1.0625rem}
${LINES} [data-cart-line-name]~p:last-child{font-weight:900;font-size:clamp(1.1rem,5.2vw,1.35rem);line-height:1.3}
${LINES} [role=group]{border:0;background:var(--bk-surface-alt)}
${LINES} li>div>div:last-child{align-items:center;gap:0}
${S} :is([data-section-type=cart_summary],[data-section-type=checkout_order_summary],[data-section-type=checkout_form]) :is(h1,h2){font-weight:900;font-size:clamp(1.9rem,8vw,2.4rem);line-height:1.3}
${SUMS}{${SHEET};border:0;border-radius:1.5rem;background:var(--bk-surface);padding:.6rem 1.25rem}
${SUMS} span{font-size:1rem}
${SUMS} li>div>div:first-child{width:3.4rem;height:4.4rem;border-radius:.7rem}
${SUMS} li p:first-child{font-size:1.0625rem}
${SUMS}>div:last-child span:last-child{font-size:1.25rem;font-weight:900;line-height:1.3}
${SUMS}>div:last-child>span:last-child{font-size:min(1.9rem,7.8vw)}
${SUMS}>div:last-child{flex-wrap:wrap;justify-content:space-between}
${FORM} section>div>div:first-child{background:none;padding:.25rem .5rem}
@media (max-width:899px){${FORM} section>div>div:first-child{padding-right:3.75rem}${S}${RTL} [data-section-type=checkout_form] section>div>div:first-child{padding-inline:3.75rem .5rem}}
${FORM} [data-checkout-style]{${SHEET};background:var(--bk-surface);border-radius:1.75rem;padding:1.75rem 1.25rem}
${FORM} form :is(input,select,textarea,.border-bk){border-color:color-mix(in srgb,var(--bk-dark) 24%,transparent)}
${FORM} form div>input{background:none}
${FORM} form :is(input,select){min-height:3.6rem}
${FORM} form textarea{border-radius:1.6rem}
${FORM} form div>span:first-child:has(+input){background:none;padding-inline:1.1rem .25rem}
${FORM} form label>span{font-size:.9375rem}
${FORM} fieldset>div{background:none;border:2px solid var(--bk-ink)!important}
${S} [data-section-type=order_tracker] input{${SHEET}}
${S} [data-self-confirm]{${SHEET};border:0;background:var(--bk-surface)}
${PANELS}{${SHEET};--t4-form:var(--bk-surface);--t4-field:var(--bk-surface-alt);--t4-field-line:transparent;background:var(--bk-surface)}
${PANELS} :is(input,select,textarea){border-color:transparent}
${PANELS} textarea{border-radius:1.6rem!important}
${S} [data-trust-style=soft] li{background:none;padding-inline:.25rem}
${S} [data-trust-style=soft] li span{font-size:.9375rem}
${S} [data-trust-style=soft] li [aria-hidden]{font-size:1.5rem;color:var(--bk-primary-display)}
`;

export const DAFTAR_SKIN_CSS = `
${S}{--t4-head:900;--t4-corner:.9rem;--t4n-blue:var(--bk-surface);--t4n-gold:var(--bk-primary);--t4n-on-gold:var(--bk-on-primary)}
${S} .bento-card,${S} main button{box-shadow:none!important}
${S}:has(>main>div:first-of-type .t4bw) .t4n-head,${S}>main>section:has(+div .t4bw){background:${SKY}}
${LIST_CSS}${CART_CSS}${S} [data-brand-story=plain]>div:has(>img){border-radius:1.5rem!important}
${S} [data-section-type=pdp_gallery] section{padding:0}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0!important;background:none!important;aspect-ratio:4/5!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_gallery]{--bk-letter:var(--bk-primary)}
${S} [data-section-type=pdp_info_block] h1{font-weight:900;--t4-name:clamp(2.6rem,12.5vw,3.9rem);line-height:${titleLines(1.25)}}
${S} [data-section-type=pdp_info_block] bdi{font-family:var(--bk-font-display);font-weight:900}
${S} [data-variant-picker] button>span[aria-hidden]{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--bk-ink) 70%,transparent)!important}
${S} .tabular-nums{font-variant-numeric:normal}
${S} [data-section-type=pdp_add_to_cart] button{border-color:transparent!important}
${S} [data-section-type=pdp_add_to_cart] section>div>div>div>div{border:0!important;box-shadow:none!important;background:var(--bk-surface-alt)}
@media (min-width:1024px){
${photoToEdge(S)}
${S} [data-section-type=pdp_gallery] .bento-card{max-width:none!important;aspect-ratio:auto!important;height:min(calc(100svh - 5rem),58rem)}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(2.5rem,11svh,7rem)}
${S} [data-section-type=pdp_info_block] h1{--t4-name:4.5rem;line-height:${titleLines(1.2)}}
}
`;
