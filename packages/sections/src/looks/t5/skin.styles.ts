import { ORDER_SHEET } from "../t4/shell/base.styles";
import { QUESTION_FORM } from "../t4/shell/finding.styles";
import { PDP, photoToEdge } from "../t4/shell/product-page.styles";
import { titleSize } from "../t4/shell/title-size";
import { T5_ROOT as S } from "./look-root";

// What the t5 looks share on the pages they do not draw themselves: the lists,
// a product's page, the cart, the order form and the pages after it. Nothing
// has an outline; what is filled in or added up lies on one quiet panel. Each
// look sets the corners (`--panel5`, `--field5`), and a dark one turns the
// panels into light sheets, so what is typed on them is dark on light.
const DARK = "[data-store-root]:has(.t5-head[data-dark])";

const LIST_CSS = `
${S} [data-catalog-sort]{border-inline-end-width:.8rem!important}
${S} .bk-cat5~* [data-catalog-rail]:not(:has(button~button~button)){display:none}
${S} div:has(>[data-catalog-rail]){margin-bottom:1.25rem}
${S} [data-catalog-rail] button{border-radius:var(--round5,99px)!important;border-color:transparent!important;font-size:1rem}
${S} :is([data-catalog-rail] button[aria-pressed=false],[data-catalog-sort],[data-catalog-filter-open]){border-color:transparent!important;background-color:var(--bk-surface-alt)!important;color:var(--bk-ink)!important}
${S} :is([data-catalog-sort],[data-catalog-filter-open],[data-catalog-search]){border-radius:var(--round5,99px)!important}
${S} [data-load-more]{border-radius:var(--more5-round,var(--round-shot,1rem))!important;background-color:var(--more5,var(--bk-surface-alt))!important;box-shadow:none!important}
${S} [data-search-wish] form :is(textarea,input):not([aria-invalid=true]){border-color:transparent!important}
${S} [data-search-wish] form textarea{border-radius:min(var(--bk-radius-input,1rem),1.4rem)!important}
${S} [data-search-wish] li>a{border-color:transparent!important;border-radius:0!important;background:none!important}
${S} [data-search-wish]>p:first-child{line-height:1.35}
${S} [data-search-wish] li>a>div{border-radius:var(--t4-corner,0)}
${S} [data-search-wish] li>a>span{padding-inline:0}
`;

const LINES = `${S} [data-section-type=cart_line_items]`;
const SUMS = ":is([data-receipt-soft],[data-recap-style]>div:last-child,[data-section-type=checkout_order_summary] .rounded-bk-card)";
const FORM = `${S} [data-section-type=checkout_form]`;
const ORDER_CSS = `
${LINES} ul{border:0;background:none;padding-inline:0}
${LINES} li>div{gap:1rem;padding-block:1rem}
${LINES} li>div>div:first-child{width:min(5.75rem,23.5vw);height:min(5.75rem,23.5vw);border-radius:var(--round-line,1rem)}
${LINES} [data-cart-line-name]{font-weight:600;font-size:1.0625rem}
${LINES} [data-cart-line-name]~p:last-child{font-weight:var(--t4-head);font-size:clamp(1rem,4.6vw,1.35rem);line-height:1.3;white-space:nowrap}
${LINES} [role=group]{border:0;background:var(--bk-surface-alt)}
${LINES} li>div>div:last-child{align-items:center;gap:0}
${S} :is([data-section-type=cart_summary],[data-section-type=checkout_order_summary],[data-section-type=checkout_form]) :is(h1,h2){font-weight:var(--t4-head);font-size:clamp(1.9rem,8vw,2.4rem);line-height:1.3}
${S} ${SUMS}{border:0;border-radius:var(--panel5,1.5rem);background:var(--bk-surface-alt);padding:.6rem 1.25rem}
${S} ${SUMS} span{font-size:1rem}
${S} ${SUMS} li>div>div:first-child{width:3.75rem;height:3.75rem;border-radius:var(--round-line,1rem)}
${S} ${SUMS} li p:first-child{font-size:1.0625rem}
${S} ${SUMS}>div:last-child span:last-child{font-size:1.25rem;font-weight:var(--t4-head);line-height:1.3}
${S} ${SUMS}>div:last-child>span:last-child{font-size:min(1.9rem,7.8vw)}
${S} ${SUMS}>div:last-child{flex-wrap:wrap;justify-content:space-between}
${S} [data-section-type=trust_strip] li{background:none;padding-inline:.25rem}
${S} [data-section-type=trust_strip] li span{font-size:.9375rem}
${S} [data-section-type=trust_strip] li [aria-hidden]{font-size:1.5rem;color:var(--icon5,var(--bk-primary))}
${FORM} section>div>div:first-child{background:none;padding:.25rem .5rem}
${FORM} form :is(input,select,textarea,.border-bk){border-color:transparent}
${FORM} form :is(input,select){min-height:3.6rem}
${FORM} form div>span:first-child:has(+input){background:none;padding-inline:1.1rem .25rem}
${FORM} form label>span{font-size:.9375rem}
${FORM} fieldset>div{background:none;border:2px solid var(--bk-ink)!important}
`;

// The sheet's own names for every colour the store's parts draw with: all of it
// means dark on light there. One left out keeps the shade made for the dark
// page, such as a pressed button as pale as its own words.
const SHEET = [
  "--bk-surface:var(--sheet)",
  "--bk-surface-alt:var(--sheet-alt)",
  "--bk-ink:var(--sheet-ink)",
  "--bk-ink-soft:color-mix(in srgb,var(--sheet-ink) 72%,var(--sheet))",
  "--bk-ink-faint:color-mix(in srgb,var(--sheet-ink) 56%,var(--sheet))",
  "--bk-divider:color-mix(in srgb,var(--sheet-ink) 18%,var(--sheet))",
  "--bk-focus-ring:var(--sheet-ink)",
  "--bk-danger:color-mix(in srgb,red 72%,black)",
  "--bk-danger-text:var(--bk-danger)",
  "--bk-success:color-mix(in srgb,seagreen 76%,black)",
  "--bk-success-text:var(--bk-success)",
  "--bk-ink-on-success:var(--sheet)",
  "--bk-primary:var(--sheet-act)",
  "--bk-on-primary:var(--sheet-act-ink)",
  "--bk-ink-on-primary:var(--sheet-act-ink)",
  "--bk-primary-text:var(--sheet-act)",
  "--bk-primary-hover:color-mix(in srgb,var(--sheet-act) 90%,black)",
  "--bk-primary-active:color-mix(in srgb,var(--sheet-act) 80%,black)",
  "--bk-primary-soft:color-mix(in srgb,var(--sheet-act) 12%,var(--sheet))",
  "--bk-primary-disabled:color-mix(in srgb,var(--sheet-act) 55%,var(--sheet))",
  "--edge5:transparent",
  "color:var(--bk-ink)",
].join(";");
const PANELS = `:is(${DARK}${ORDER_SHEET},${DARK} ${QUESTION_FORM})`;
const DARK_FORM = `${DARK} [data-section-type=checkout_form]`;
// A shop's own black or navy would leave its buttons as dark as the page: those
// get an edge in a lighter shade of the same colour. Lighter colours get none.
const EDGE = "oklch(from var(--bk-primary) calc(l + .4) c h/calc((.47 - l)*20))";
const DARK_CSS = `
${DARK} :is(a,button).bg-bk-primary:not(:focus-visible){outline:1.5px solid var(--edge5,${EDGE});outline-offset:-1.5px}
${DARK} ${SUMS}{${SHEET};background:var(--bk-surface)}
${DARK_FORM} [data-checkout-style]{${SHEET};background:var(--bk-surface);border-radius:var(--panel5,1.5rem);padding:1.75rem 1.25rem}
${DARK_FORM} form :is(input,select,textarea,div:has(>input)){background-color:var(--bk-surface-alt)}
${DARK_FORM} form div>input{background:none}
${DARK} [data-section-type=order_tracker] input{${SHEET}}
${DARK} [data-self-confirm]{${SHEET};border:0;background:var(--bk-surface)}
${PANELS}{${SHEET};--t4-form:var(--bk-surface);--t4-field:var(--bk-surface-alt);--t4-field-line:transparent;background:var(--bk-surface)}
${PANELS} :is(input,select,textarea){border-color:transparent}
`;

// A product's photo runs to the edges of a phone and to the edge of a
// computer's screen, as the opening does.
const PRODUCT_CSS = `
${S} [data-section-type=pdp_gallery] section{padding:0}
${S} [data-section-type=pdp_gallery] .bento-card{border:0!important;border-radius:0!important;background:none!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important}
${S} [data-section-type=pdp_info_block] h1{font-weight:var(--t4-head);--t4-name:clamp(2.4rem,11.4vw,3.75rem);line-height:var(--line5,1.2)}
${S} [data-section-type=pdp_info_block] bdi{font-family:var(--bk-font-display);font-weight:var(--t4-head)}
${S} [data-section-type=pdp_add_to_cart] button{border-color:transparent!important}
${S} [data-variant-picker] button{border-radius:var(--round5,99px)}
${S} [data-section-type=pdp_add_to_cart] section>div>div>div>div{border:0!important;box-shadow:none!important;background:var(--bk-surface-alt)}
/* On a short phone the photo leaves room for the name above the buy bar. */
@media (max-width:699px){${S} [data-section-type=pdp_gallery] .bento-card{max-height:max(340px,calc(100svh - 266px))}}
@media (max-width:699px){
${PDP} .bk-g5-fives>*{grid-column:auto!important;--shot:var(--shot-one)!important}
${PDP} .bk-g5>:last-child:nth-child(odd):not(:first-child){display:none}
}
@media (min-width:1024px){
${photoToEdge(S)}
${S} [data-section-type=pdp_gallery] .bento-card{max-width:none!important;aspect-ratio:auto!important;height:min(calc(100svh - 64px),58rem)}
${S}${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:clamp(2.5rem,11svh,7rem)}
${S} [data-section-type=pdp_info_block] h1{--t4-name:4.5rem}
}
`;

// The photo with a question stands as tall as the look's own scenes, its line
// as large as theirs and its button where theirs is.
const ASK = `${S} [data-photo-ask]`;
const ASK_CSS = `
${ASK}{aspect-ratio:auto;min-height:0;height:clamp(540px,calc(100svh - 60px),860px);background:var(--bk-secondary)}
${ASK}>div:last-child{height:100%;padding:min(2.4rem,6svh) 1.25rem 1.4rem}
${ASK}>div:last-child>div{flex:1;display:flex;flex-direction:column}
${ASK} h2{font-weight:var(--t4-head);font-size:${titleSize("clamp(2.6rem,12.6vw,4rem)", "(100vw - 2.5rem)", 3)};line-height:var(--line5,1.16);text-shadow:var(--ask5-shade,none)}
${ASK} a{margin-top:auto;justify-content:center;min-height:3.5rem;border-radius:var(--round5,99px);background:var(--ask5);color:var(--ask5-ink);font-weight:700;font-size:1.125rem}
${S} :is([data-photo-ask],[data-section-type=pdp_add_to_cart]) a svg{filter:none}
@media (max-width:599px){${ASK}:has(h2[data-sentence]) img{object-position:50% 45%}}
@media (max-width:599px) and (max-height:640px){${ASK} img{object-position:50% 40%}}
@media (min-width:600px) and (max-width:1023px){${ASK} img{object-position:50% 45%}}
@media (min-width:1024px){
${ASK}{height:clamp(480px,min(calc(100svh - 64px),54vw),900px)}
${ASK}>div:last-child{height:auto;padding-inline:max(3.5rem,5vw)}
${ASK}>div:last-child>div{display:block}
${ASK} h2{font-size:${titleSize("min(5.4vw,12svh,5.75rem)", "min(38vw,33rem)", 3)}}
${ASK} a{margin-top:2rem;min-width:13.75rem}
}
`;

// The parcel of the thank-you page is taped in the look's own colour. Its label
// is printed in a plain face: the looks' wide digits pushed the last one off it.
const PARCEL_CSS = `
${S} .p-label{font-family:Arial,Helvetica,sans-serif}
${S} .bk-parcel{--red:var(--tape5,var(--bk-primary));--lit5:color-mix(in srgb,var(--red) 84%,white);--dim5:color-mix(in srgb,var(--red) 84%,black)}
${S} .p-tape{background:linear-gradient(var(--lit5),var(--red) 30%,var(--dim5))}
${S} .p-tape-end path{fill:var(--dim5)}
${S} .p-roll i{background:radial-gradient(circle,transparent 0 8.5px,#d8b183 9px 11.5px,var(--dim5) 12px 13px,var(--red) 13.5px)}
`;

export const SKIN_CSS = `
${S}{--t4-head:800;--t4-marked:max(1.25,var(--line5,1.16));--ask5:var(--bk-on-secondary);--ask5-ink:var(--bk-secondary);--sheet-act:var(--bk-primary);--sheet-act-ink:var(--bk-on-primary)}
${S} [data-section-type=site_header]{background:var(--bk-secondary)}
${S} .bento-card,${S} main button:not([data-catalog-add]){box-shadow:none!important}
/* The order box that stays in view on a computer's cart page passes under the
   strip at the very end, as it does under the footer. */
${S} [data-powered-by-fermi]{position:relative}
${S} [data-brand-story=plain]>div:has(>img){border-radius:var(--panel5,1.5rem)!important}
${LIST_CSS}${ORDER_CSS}${DARK_CSS}${PARCEL_CSS}${PRODUCT_CSS}${ASK_CSS}`;
