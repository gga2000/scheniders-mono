// The shared pages (product, cart, checkout, search, thank-you, tracking,
// policies) in the rail look. Looks only, no behaviour: square corners where
// the kit's radius token cannot reach, quiet card edges, calm naskh titles,
// and a product page whose photo hangs from the header's rail.

import { afterPage, pageParts, roomCss } from "../page-parts";

const PHOTO = '[data-section-type="pdp_gallery"]';
const HAS_PHOTO = `:has(${PHOTO})`;
const page = `[data-store-root]${HAS_PHOTO}`;
const parts = pageParts(HAS_PHOTO);
/** The product page's sections that stand beside the photo. */
const BESIDE = ["pdp_info_block", "pdp_variants", "pdp_add_to_cart", "pdp_direct_order", "piece_words", "product_attributes", "accordion_richtext"]
  .map((t) => `>[data-section-type="${t}"]`)
  .join(",");

const CARDS = '[data-section-type^="cart_"],[data-section-type^="checkout_"],[data-section-type^="order_"],[data-section-type="track_order_lookup"],[data-section-type="policy_content"]';

/** Shared order pages that lay themselves out left to right in every language. */
const RTL_PAGES = '[data-section-type^="cart_"],[data-section-type^="checkout_"],[data-section-type^="order_"]';

export const SKIN_CSS = `
${roomCss(80, 112)}
[data-store-root]{--bk-radius-pill:0px!important;font-variant-numeric:lining-nums}
[data-store-root] .tabular-nums{font-variant-numeric:lining-nums tabular-nums}
[data-store-root] :is(a,button,input,select,textarea,label).rounded-full{border-radius:0}
[data-store-root] :is(h1,h2,h3):is(.font-black,.font-bold){font-weight:500}
[data-store-root] :is(${CARDS}) :is(.bento-card,[style*="--bk-border-thickness"]:not([aria-hidden])){border-color:color-mix(in srgb,var(--bk-ink) 22%,transparent)!important}
[data-store-root] :is(${CARDS}) :is(input,select,textarea){border-color:color-mix(in srgb,var(--bk-ink) 55%,transparent)!important}
[data-store-root] ${PHOTO}>section{padding-block:5px 0}
[data-store-root] ${PHOTO} .bento-card{border:0!important;aspect-ratio:.786;width:88%}
[data-store-root] ${PHOTO} .bento-card:only-child{width:100%}
[data-store-root] ${PHOTO} .bento-card{background:none!important}
[data-store-root] ${PHOTO} .bento-card img{object-position:50% 100%}
/* A cut-out keeps its hanger: the whole piece, hung from the rail above. */
[data-store-root] ${PHOTO} .bento-card:has(img[src*="t1_rail%2Fp"]){aspect-ratio:.9}
[data-store-root] ${PHOTO} .bento-card img[src*="t1_rail%2Fp"]{object-fit:contain!important;object-position:50% 0!important}
[data-store-root] [data-pdp-info-plain]{max-width:none}
[data-store-root] [data-pdp-info-plain] h1{font-size:clamp(29px,3vw,44px);line-height:1.55}
[data-store-root] [data-pdp-info-plain] h1+div>bdi{font-family:var(--bk-font-body);font-size:21px;font-weight:500}
/* The page's lazy wrapper would keep the buy bar inside its own section. */
${parts}:has(>[data-section-type="pdp_add_to_cart"]){content-visibility:visible!important}
.ra-header [role="group"]{background:none!important}
@media (min-width:1024px){
[data-section-type="pdp_add_to_cart"] .fixed{display:none}
${page}{--edge:max(2rem,calc((100vw - var(--look-room))/2 + 1rem));--photo:min(50vw - 3rem,max(41rem,min(var(--look-room)*.5125,(100svh - 7rem)*.786)))}
${parts}:has(>${PHOTO}){width:var(--photo)}
${parts}:has(>${PHOTO}) ${"section>div"}{padding-inline:0}
${parts}:is(:has(${BESIDE})) section{padding-inline:0}
${parts}:is(:has(${BESIDE})) section>div{max-width:none;margin-inline:0}
${parts}:has(>[data-section-type="pdp_info_block"]) section{padding-top:4.5rem}
${parts}:not(:has(>${PHOTO})):not(:has(${BESIDE})),${afterPage(HAS_PHOTO)}{clear:both}
}
`;

/** The product page's two columns, the photo on the side read first. */
export function columnsCss(rtl: boolean): string {
  const [photo, words] = rtl ? ["right", "left"] : ["left", "right"];
  return `@media (min-width:1024px){
${parts}:has(>${PHOTO}){float:${photo};margin-${photo}:var(--edge);margin-bottom:4rem}
${parts}:is(:has(${BESIDE})){margin-${words}:var(--edge);margin-${photo}:calc(var(--edge) + var(--photo) + 5rem)}
}
${
    rtl
      ? `[data-store-root] :is(${RTL_PAGES}){direction:rtl}
[data-store-root] :is(${RTL_PAGES}) :is(.text-left,li p,li span){text-align:right}
[data-store-root] [data-section-type="order_tracker"] [class*="lg:items-end"]{align-items:flex-start}
[data-store-root] [data-section-type="order_tracker"] ol .absolute.top-10{left:auto!important;right:18px}
[data-store-root] [data-section-type="checkout_form"] button[type="submit"] .material-symbols-outlined{transform:scaleX(-1)}`
      : ""
  }`;
}
