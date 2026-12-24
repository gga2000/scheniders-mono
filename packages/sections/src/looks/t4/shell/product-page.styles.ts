import { T4_ROOT } from "./base.styles";

// The product page these looks share. The page's sections are siblings
// under the store root, so on a computer the root becomes the grid, the way
// the storefront's own cart page does it: the photo on the side
// reading starts from, and the name, price and button stand beside it.
export const PDP = `${T4_ROOT}:has(> div > [data-section-type=pdp_info_block])`;
const SIDE = ["pdp_info_block", "pdp_variants", "pdp_add_to_cart", "gift_flow", "accordion_richtext"]
  .map((type) => `[data-section-type=${type}]`)
  .join(",");

export const PRODUCT_PAGE_CSS = `
@media (max-width:899px){${PDP} [data-section-type=product_grid] :is(.t4s-grid,.t4m-grid,.t4w-grid,.t4n-grid)>:last-child:nth-child(odd):not(:first-child){display:none}}
@media (min-width:1024px){
${PDP}{display:grid;align-content:start;grid-template-columns:[full-start] minmax(1rem,1fr) [photo-start] minmax(0,38rem) [photo-end] 3.5rem [side-start] minmax(0,28rem) [side-end] minmax(1rem,1fr) [full-end]}
${PDP}:is(:lang(ar),:lang(ckb),:lang(ku)){grid-template-columns:[full-start] minmax(1rem,1fr) [side-start] minmax(0,28rem) [side-end] 3.5rem [photo-start] minmax(0,38rem) [photo-end] minmax(1rem,1fr) [full-end]}
${PDP}>*{grid-column:full;min-width:0}
${PDP}>div:has(>:is(${SIDE})){grid-column:side}
${PDP}>div:has(>[data-section-type=pdp_gallery]){grid-column:photo;grid-row:span 60;align-self:start;padding-block:2.5rem}
${PDP}>div:has(>[data-section-type=accordion_richtext]){grid-row:span 60}
${PDP} [data-section-type=accordion_richtext] section{padding-inline:1rem}
${PDP}>div:has(>[data-section-type=pdp_info_block]){padding-top:3.5rem}
${PDP} [data-section-type=pdp_gallery] .bento-card{max-width:min(100%,calc((100svh - 12rem)*var(--t4-photo,1)))}
}
`;

/** On a computer, one look's photo runs to the edge of the screen on the
 *  side the page is read from. `look` is that look's own store root. */
export const photoToEdge = (look: string) => `
${look}${PDP}>div:has(>[data-section-type=pdp_gallery]){grid-column:full-start/photo-end;padding-block:0}
${look}${PDP}:is(:lang(ar),:lang(ckb),:lang(ku))>div:has(>[data-section-type=pdp_gallery]){grid-column:photo-start/full-end}
`;
