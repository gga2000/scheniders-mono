import { RTL } from "../shell/base.styles";
import { PDP, photoToEdge } from "../shell/product-page.styles";
import { titleLines, titleSize } from "../shell/title-size";

// The header floats over whatever comes first, so the page's ground shows
// around it: `--t4m-over` is its height, and how far the opening, a list's
// band of colour and a product's photo lie under it. What the shop shows above
// the header (the order bar, a road notice) keeps its place. The forms sit on
// pale round panels.
const S = "[data-store-root]:has(.t4m-head)";

// A page that lists products opens with a band of colour that runs up behind
// the header, so it starts where the home page's rooms left off.
const LIST = `${S} [data-section-type=product_grid]:has([data-catalog-grid])`;
const FIRST_LIST = `${S}>main>div:first-of-type>[data-section-type=product_grid]:has(.t4m-heading)`;
const LIST_CSS = `
${LIST}{overflow:clip}
${FIRST_LIST}{margin-top:calc(var(--t4m-over)*-1);padding-top:var(--t4m-over)}
${LIST} .t4m-heading{--tone:var(--bk-accent);color:var(--bk-words-on-accent);position:relative;isolation:isolate;margin-bottom:1.75rem;padding:1rem 0 1.75rem}
${LIST} .t4m-heading[data-text=light]{color:color-mix(in srgb,var(--bk-light) 40%,white)}
${LIST} .t4m-heading[data-text=dark]{color:var(--bk-dark)}
${LIST} .t4m-heading::before{content:"";position:absolute;z-index:-1;inset:-12rem calc(50% - 50vw) 0;border-radius:0 0 2.25rem 2.25rem;background:var(--tone)}
${S} [data-catalog-sort]{border-inline-end-width:.8rem!important}
${S} [data-catalog-rail] button{border-radius:9rem!important;border-color:transparent!important;font-size:1rem}
${S} :is([data-catalog-rail] button[aria-pressed=false],[data-catalog-sort],[data-catalog-filter-open]){border-color:transparent!important;background-color:var(--bk-surface-alt)!important;color:var(--bk-ink)!important}
@media (min-width:900px){${LIST} .t4m-heading{margin-bottom:2.5rem;padding:2rem 0 3rem}${LIST} .t4m-heading::before{border-radius:0 0 3rem 3rem}${LIST} .t4m-heading h1,${LIST} .t4m-heading h2{font-size:${titleSize("clamp(5rem,8vw,8.5rem)", "90vw", 2)}}}
`;

// The cart and the order form: what is bought stands on the page itself with
// its photo at a size worth seeing, what it costs sits on one pale panel, and
// nothing has an outline.
const PANEL = `${S} :is([data-receipt-soft],[data-recap-style]>div:last-child,[data-section-type=checkout_order_summary] .rounded-bk-card)`;
const CART_CSS = `
${S} [data-section-type=cart_line_items] ul{border:0;background:none;padding-inline:0}
${S} [data-section-type=cart_line_items] li>div{gap:1rem;padding-block:1rem}
${S} [data-section-type=cart_line_items] li>div>div:first-child{width:min(5.75rem,23.5vw);height:min(5.75rem,23.5vw);border-radius:1.35rem}
${S} [data-section-type=cart_line_items] [data-cart-line-name]{font-weight:600;font-size:1.0625rem}
${S} [data-section-type=cart_line_items] [data-cart-line-name]~p:last-child{font-weight:900;font-size:clamp(1.05rem,5.2vw,1.35rem);line-height:1.3}
${S} [data-section-type=cart_line_items] [role=group]{border:0;background:var(--bk-surface-alt)}
${S} [data-section-type=cart_line_items] li>div>div:last-child{align-items:center;gap:0}
${S} [data-section-type=cart_line_items] li>div>div:last-child>button{font-size:.9375rem}
${S} :is([data-section-type=cart_summary],[data-section-type=checkout_order_summary],[data-section-type=checkout_form]) :is(h1,h2){font-weight:900;font-size:clamp(1.9rem,8vw,2.4rem);line-height:1.3}
${PANEL}{border:0;background:var(--bk-surface-alt);padding:.6rem 1.25rem}
${PANEL} span{font-size:1rem}
${PANEL} li>div>div:first-child{width:3.75rem;height:3.75rem;border-radius:1rem}
${PANEL} li p:first-child{font-size:1.0625rem}
${PANEL}>div:last-child span:last-child{font-size:1.25rem;font-weight:900;line-height:1.3}
${PANEL}>div:last-child>span:last-child{font-size:min(1.9rem,7.8vw)}
${PANEL}>div:last-child{flex-wrap:wrap;justify-content:space-between}
${S} [data-trust-style=soft] li{background:none;padding-inline:.25rem}
${S} [data-trust-style=soft] li span{font-size:.9375rem}
${S} [data-trust-style=soft] li [aria-hidden]{font-size:1.5rem;color:var(--bk-primary-display)}
${S} [data-section-type=checkout_form] section>div>div:first-child{background:none;padding:.25rem .5rem}
${S} [data-section-type=checkout_form]{--bk-field:var(--bk-field-bare)}
${S} [data-section-type=checkout_form] form ::placeholder{color:color-mix(in srgb,var(--bk-ink) 66%,transparent)}
${S} [data-section-type=checkout_form] form :is(input,select,textarea,.border-bk){border-color:transparent}
${S} [data-section-type=checkout_form] form :is(input,select){min-height:3.6rem}
${S} [data-section-type=checkout_form] form div>span:first-child:has(+input){background:none;padding-inline:1.1rem .25rem}
${S} [data-section-type=checkout_form] form label>span{font-size:.9375rem}
${S} [data-section-type=checkout_form] fieldset>div{background:none;border:2px solid var(--bk-ink)!important}
`;

export const SELLA_SKIN_CSS = `
${S}{--t4m-over:calc(4.2rem + env(safe-area-inset-top,0px));--t4-head:900;--t4-marked:1.35;--t4-corner:1.35rem;--bk-radius-input:1.55rem!important;--bk-radius-card:1.9rem!important}
@media (min-width:900px){${S}{--t4m-over:5.25rem}}
${S}>main>div:first-of-type .t4bl{--over:var(--t4m-over)}
${S} [data-section-type=site_header]{background:none!important}
${S} .bento-card,${S} main button{box-shadow:none!important}
${S} [data-lazy]:has(>[data-section-type=dish_basket]){content-visibility:visible!important}
${CART_CSS}${LIST_CSS}${S} [data-brand-story=plain]>div:has(>img){border-radius:1.9rem!important}
@media (max-width:899px){${S} [data-brand-story=plain]>div:has(>img){margin-inline:-.25rem}}
${S} [data-section-type=pdp_gallery] section{padding:0}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0 0 2.25rem 2.25rem!important;background:none!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_gallery]{--t4-blank:var(--bk-secondary);--bk-letter:var(--bk-accent)}
${S} [data-section-type=pdp_info_block] h1{font-weight:900;--t4-name:clamp(2.4rem,11vw,3.5rem);line-height:${titleLines(1.2)}}
${S} [data-section-type=pdp_info_block] bdi{font-family:var(--bk-font-display);font-weight:900}
${S} [data-section-type=pdp_add_to_cart] button{border-color:transparent!important}
${S} [data-section-type=pdp_add_to_cart] section>div>div>div>div{border:0!important;box-shadow:none!important}
${S} .p-label{font-size:13.2px;letter-spacing:0}
@media (max-width:1023px){${S}:has([data-section-type=pdp_info_block]) :is(div:has(>[data-section-type=pdp_gallery] .bento-card)){margin-top:calc(var(--t4m-over)*-1)}${S} [data-section-type=pdp_gallery] [data-name-letter]{top:3.5rem}}
@media (min-width:1024px){
${photoToEdge(S)}
${S}${PDP}>main>div:has(>[data-section-type=pdp_gallery]){margin-top:calc(var(--t4m-over)*-1)}
${S} [data-section-type=pdp_gallery] .bento-card{border-radius:0!important;max-width:none!important;aspect-ratio:auto!important;height:min(100svh,60rem)}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(3rem,13svh,8rem)}
${S} [data-section-type=pdp_info_block] h1{--t4-name:4rem;line-height:${titleLines(1.15)}}
}
`;
