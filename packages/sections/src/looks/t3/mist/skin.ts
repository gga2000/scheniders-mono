// The pages Mist does not draw itself lie on the same sunny table. Under a
// `sunny_band` a page's own title moves up onto the wall and stands on the
// table's edge; what the shopper pays, fills in or reads is a sheet of cream
// paper on it, without lines or outlines.

import { baseSkin } from "../skin";

const ROOT = "[data-store-root]";
const CREAM = "#fffaf0";
const SHADOW = "0 1.6rem 2.8rem -1.8rem rgb(111 46 8/.4)";
const PAPER = `background:${CREAM}!important;border:0!important;border-radius:1.6rem!important;box-shadow:${SHADOW}!important`;
const RECEIPT = ".rounded-bk-card.divide-dashed";

const type = (...names: string[]) => names.map((n) => `[data-section-type=${n}]`).join(",");

// The section right under the band. In the store every section has a box of
// its own; in the editor's preview the sections are siblings. Nothing else is
// pulled up, so a title is never cream on cream when a merchant moves things.
const UNDER = `${ROOT} :is(div:has(>${type("sunny_band")})+div>*,${type("sunny_band")}+*)`;
const EMPTY = ":has(>[data-cart-empty])";
/** A section whose title stands on the wall. */
const TITLED = `${UNDER}:is(${type("cart_line_items", "order_confirmation", "order_tracker")},${type("brand_story")}:not(:has(img)),${EMPTY}):has(h1)`;
/** The box that holds the title and the words after it. */
const BOX = `${TITLED} div:has(>h1)`;
const TRACKER = `${TITLED}${type("order_tracker")}>section>div`;
const FORM = `${UNDER}${type("checkout_form")}:not(${EMPTY})`;

export const MIST_SKIN = `${baseSkin("999px")}
${ROOT}{overflow-x:clip}
${ROOT} :is([data-section-type^=cart_],[data-section-type^=checkout_],[data-section-type^=order_],${type("policy_content", "brand_story", "faq_contact_split", "photo_ask")}) :is(h1,h2){font-weight:900!important}
${ROOT} :is(${type("policy_content", "faq_contact_split", "brand_story")}) h1{font-size:clamp(2.4rem,9.5vw,4rem);line-height:1.05}
${ROOT} ${type("faq_contact_split")} a{border-color:transparent}
${ROOT} :is(${RECEIPT},${type("checkout_form")} [data-checkout-style=soft],[data-steps-style=soft]>ol,${type("policy_content")} article,${type("order_tracker")}>section>div){${PAPER}}
${ROOT} ${RECEIPT}{padding:.5rem 1.25rem}
${ROOT} ${RECEIPT} :is(*,li){border-color:transparent}
${ROOT} ${RECEIPT}>:last-child>:last-child{font-family:var(--look-display);font-size:2rem;font-weight:900;line-height:1}
${ROOT} [data-steps-style=soft]>ol{padding:.6rem}
${ROOT} [data-steps-style=soft] li>div{background:none!important;border:0!important;box-shadow:none!important}
${ROOT} ${type("order_tracker")} input{border-color:color-mix(in srgb,var(--bk-ink) 14%,transparent)!important}
${ROOT} [data-cart-style=soft] [role=group]{border:0;border-radius:999px;background:${CREAM}}
${ROOT} [data-cart-style=soft] :is([data-cart-line-name],[data-cart-line-name]~p>bdi){font-family:var(--look-display)}
${ROOT}${ROOT} :is([data-section-type^=cart_],[data-section-type^=checkout_],[data-section-type^=order_],${type("sticky_cta_bar")}) a:is([href*="wa.me"],[href*="/track"]){background:${CREAM}!important;border-color:transparent!important;border-radius:999px!important}
${ROOT} [data-trust-style=soft] li{background:none}
${ROOT} [data-catalog-rail]:has(>:only-child),${ROOT}:has(.sun-bleed) [data-catalog-rail]:not(:has(>:nth-child(3))){display:none}
${ROOT} :is([data-catalog-filter-open],[data-catalog-sort],[data-catalog-rail]>[aria-pressed=false]){border-color:transparent!important;background-color:${CREAM}!important}
${ROOT}:not(:has([data-cart-empty])) .sun-empty,${ROOT}:has([data-cart-empty]) .sun-full{display:none}
${ROOT}:has([data-sunny-band=rtl]){--sun-side:right}
${TITLED}{z-index:1;margin-top:calc(-1*(var(--sun-edge) + 2.9*var(--sun-title)))}
${UNDER}${type("order_confirmation")}{--size:calc(.66*var(--sun-title));--most:min(6.4em,46vw)}
${UNDER}${type("order_tracker")}{--size:calc(.7*var(--sun-title));--most:min(5.6em,48vw);--lead:1.14}
${UNDER}${EMPTY}{--size:calc(.84*var(--sun-title));--most:min(5.6em,54vw);--wide:72rem}
${TITLED} :is(section,[data-cart-empty]){padding-top:0}
${BOX}{display:grid;grid-template-rows:calc(2.9*var(--sun-title)) calc(.42*var(--size,var(--sun-title)) + .7rem);grid-auto-rows:auto;align-content:start;gap:0;width:100%;max-width:var(--wide,none);min-height:calc(2.9*var(--sun-title) + var(--sun-edge));margin-bottom:0;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;justify-items:var(--sun-side,left);text-align:var(--sun-side,left)}
${BOX}::before{content:"";grid-row:2}
${BOX}>*{margin-top:0;margin-inline:0}
${BOX} :is(p,span){color:var(--bk-ink)!important}
${BOX}>h1{grid-row:1;align-self:end;max-width:var(--most,5.6em);margin:0 0 -.33em;color:#fff3dc!important;font-size:var(--size,var(--sun-title));line-height:var(--lead,.98);text-shadow:0 .03em .4em rgb(70 30 5/.4)}
${BOX}>p{font-weight:500}
${BOX}>.material-symbols-outlined,${BOX}>span>[aria-hidden]{display:none}
${BOX}>span{margin-bottom:.35rem;padding:0;background:none!important;font-size:1.05rem;font-weight:700}
${BOX}>a{border:0;border-radius:999px;background:var(--bk-primary);font-size:1.05rem}
${BOX}>a,${BOX}>a>span{color:var(--bk-on-primary)!important}
${BOX}>div+a{margin-top:1.25rem}
${TRACKER}{max-width:72rem;padding:0;background:none!important;box-shadow:none!important}
${TRACKER}>:is(form,.pt-bk-lg){${PAPER};max-width:36rem;margin-top:1rem;padding:1.25rem}
${ROOT}:has([data-sunny-band=rtl]) ${type("order_tracker")}>section>div>:is(form,.pt-bk-lg){margin-left:auto}
${FORM}{z-index:1;margin-top:calc(-1*var(--sun-edge) - .5rem)}
${FORM} [data-i18n-field=call_promise_i18n]{font-weight:800}
${FORM}>section>div>.bg-bk-surface-alt:not([data-checkout-style]){padding:.5rem .25rem;background:none}
${FORM}>section>div>.bg-bk-surface-alt:not([data-checkout-style]) p{color:var(--bk-ink)}
@media (min-width:1024px){
${ROOT}:has(${type("sunny_band")}) div:has(>${type("checkout_order_summary")}){z-index:1;margin-top:calc(-.62*var(--sun-edge))}
${ROOT}:has(${type("sunny_band")}) ${type("cart_summary")}>section{padding-top:.25rem}
${BOX}>p{font-size:1.2rem}
${ROOT} [data-catalog-grid]>div:has(>[data-catalog-rail]){flex-flow:row wrap;align-items:center;gap:.75rem 1.5rem;margin-bottom:2rem}
${ROOT} [data-catalog-grid]>div>:has(>[data-result-count],>[data-catalog-search-all]){order:2;flex:1}
${ROOT} [data-catalog-grid]>div>[data-catalog-rail]{order:1}
${ROOT} [data-catalog-grid]>div:has(>[data-catalog-rail])>:is(:has(>[data-catalog-search]),[data-catalog-rail]~*){flex-basis:100%}
${ROOT} [data-catalog-grid]>div>[data-catalog-rail]~*{order:3}
}
`;
