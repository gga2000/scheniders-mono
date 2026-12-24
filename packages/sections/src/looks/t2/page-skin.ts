// The product page of the t2 looks on a computer: the photo stays put on the
// reader's first side while the name, the choice, the button and the facts
// run beside it. Phones keep the single column. Same technique as the cart
// and checkout grid in the storefront's globals.css. The cart and the order
// form also start from the right in Arabic and Kurdish.

const PDP = '[data-store-root]:has(> div > [data-section-type="product_facts"])';
const BUY = ["pdp_info_block", "pdp_variants", "pdp_add_to_cart", "product_facts"];

export const PRODUCT_PAGE_CSS = `
@media (min-width:1024px){
${PDP}{display:grid;grid-auto-flow:row dense;align-content:start;grid-template-columns:[full-start] minmax(1rem,1fr) [photo-start] minmax(0,52rem) [photo-end] 2.5rem [buy-start] minmax(0,32rem) [buy-end] minmax(1rem,1fr) [full-end]}
${PDP}:is(:lang(ar),:lang(ckb),:lang(ku)){grid-template-columns:[full-start] minmax(1rem,1fr) [buy-start] minmax(0,32rem) [buy-end] 2.5rem [photo-start] minmax(0,52rem) [photo-end] minmax(1rem,1fr) [full-end]}
${PDP}>*{grid-column:full;min-width:0}
[data-store-root]>div:has(>[data-section-type="pdp_gallery"]){grid-column:photo;grid-row:span ${BUY.length + 1}}
[data-store-root]>div>[data-section-type="pdp_gallery"]{position:sticky!important;top:5.5rem}
[data-store-root]>div:has(>[data-section-type="pdp_gallery"]) section{padding-inline:0}
[data-store-root]>div:has(>[data-section-type="pdp_gallery"]) section>div{max-width:none}
${BUY.map((t) => `${PDP}>div:has(>[data-section-type="${t}"])`).join(",")}{grid-column:buy}
${PDP}>div:has(>[data-section-type="product_facts"]){grid-row:span 2}
${BUY.map((t) => `${PDP}>div>[data-section-type="${t}"]>section`).join(",")}{padding-inline:0}
}
[data-store-root]:is(:lang(ar),:lang(ckb),:lang(ku)) :is(${["cart_line_items", "cart_summary", "checkout_form", "checkout_order_summary", "order_tracker", "policy_content"].map((t) => `[data-section-type="${t}"]`).join(",")}){direction:rtl}
:is([data-section-type="checkout_form"],[data-section-type="order_tracker"]) :is(input:not([type=radio],[type=checkbox]),select,textarea){background-color:var(--bk-surface-alt)!important;box-shadow:0 0 0 1.5px color-mix(in srgb,var(--bk-ink) 22%,transparent)}
:is([data-section-type="checkout_form"],[data-section-type="order_tracker"]) :is(input:not([type=radio],[type=checkbox]),select,textarea):focus{box-shadow:0 0 0 2.5px var(--bk-ink)}
`;
