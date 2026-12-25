// The Lapis page skin: the card grid's rhythm, and the shared pages (product,
// cart, checkout, search, policies) dressed as the same shop. One rule for
// form: what holds something is sunk into the cloth (a well), what can be
// pressed is gold or underlined, and round is only for a thing under one
// finger. Shared sections draw their edges inline from the brand kit, hence
// the few `!important`.

import { WELL_CSS } from "./well";
import { afterPage, roomCss } from "../page-parts";

const ROOT = "[data-store-root]";
const FIELDS = `${ROOT} :is(input:not([type=radio],[type=checkbox],[type=range],[type=hidden]),select,textarea)`;

const part = (...types: string[]) => `${ROOT} :is(${types.map((t) => `[data-section-type=${t}]`).join(",")})`;

/** The wrapper RenderPage puts around a section, once it follows the gallery. */
const PHOTOS = `${ROOT} div:has(>[data-section-type=pdp_gallery])`;
const BUY = `${PHOTOS}~div:has(>:is(${["pdp_info_block", "pdp_variants", "pdp_add_to_cart", "trust_strip", "piece_facts", "accordion_richtext", "product_attributes"]
  .map((t) => `[data-section-type=${t}]`)
  .join(",")}))`;

/** Wells the wide-screen grid stretches so its last row is always full: the
 *  position in the run of ten, then its place from the end. */
const WIDE_TAIL = [
  [2, 1], [2, 3], [3, 2], [4, 1], [4, 2], [5, 1], [4, 4], [5, 3], [7, 1], [7, 2], [8, 1], [7, 3], [7, 5], [10, 2],
]
  .map(([at, fromEnd]) => `.lz-grid>*:nth-child(10n+${at}):nth-last-child(${fromEnd})`)
  .join(",");

export const SKIN_CSS = `${WELL_CSS}
${roomCss(72, 104)}
${ROOT}{color-scheme:dark;--bk-radius-pill:var(--bk-radius-input)!important;--lz-title:var(--bk-font-display);box-shadow:0 6rem 0 color-mix(in srgb,var(--bk-surface) 62%,#00020f)}
/* The display face is for titles. Names, prices, buttons and labels are read at
   small sizes, so shared sections get the text face there. */
${ROOT} :is(p,span,a,button,li,dt,dd,b,strong,bdi,label,legend,summary,h3,h4),[data-pdp-info-plain]{--bk-font-display:var(--bk-font-body)}
.lz-title{font-family:var(--lz-title)!important}
/* A piece is introduced by its name, in the title face; the price is quieter. */
[data-section-type=pdp_info_block] h1{font-family:var(--lz-title)!important;font-size:34px!important;font-weight:500!important;line-height:1.4!important}
[data-section-type=pdp_info_block] h1+div bdi:first-child{font-size:23px!important;font-weight:400!important}
[data-axis-value]:not([aria-pressed=true]){border-color:color-mix(in srgb,var(--bk-ink) 48%,var(--bk-surface))!important}
[data-axis-value]:disabled{opacity:.6!important}
[data-category-links] a{border-color:color-mix(in srgb,var(--bk-ink) 36%,var(--bk-surface))!important;color:var(--bk-ink)!important}
${ROOT} ::selection{background:var(--bk-primary);color:var(--bk-on-primary)}

.lz-grid{--lz-g:12px;container-type:inline-size;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--lz-g);row-gap:2.5rem}
.lz-card-well{height:calc((100cqw - var(--lz-g))/2*1.18)}
@media (max-width:767px){
.lz-grid>*:nth-child(5n+1),.lz-grid>*:nth-child(5n+2):last-child,.lz-grid>*:nth-child(5n+4):last-child{grid-column:span 2}
.lz-grid>*:nth-child(5n+1) .lz-card-well,.lz-grid>*:nth-child(5n+2):last-child .lz-card-well,.lz-grid>*:nth-child(5n+4):last-child .lz-card-well{height:74cqw}
}
@media (min-width:768px){
.lz-grid{--lz-g:20px;grid-template-columns:repeat(4,minmax(0,1fr));row-gap:4.5rem}
.lz-card-well{height:calc((100cqw - 3*var(--lz-g))/4*1.26)}
.lz-grid>*:nth-child(10n+1),.lz-grid>*:nth-child(10n+6),${WIDE_TAIL}{grid-column:span 2}
}
.lz-card-well{border-radius:3px;box-shadow:0 18px 26px -10px rgb(0 2 16/.7)}
.lz-card-well::after{background:none;box-shadow:none}
.lz-card a:focus-visible{outline:2px solid var(--bk-primary);outline-offset:6px;border-radius:4px}

.lz-header{box-shadow:0 1px 0 rgb(170 190 255/.14)}
.lz-header a:focus-visible,.lz-header button:focus-visible,.lz-footer a:focus-visible{outline:2px solid var(--bk-primary);outline-offset:2px}
.lz-header button.rounded-full:hover,.lz-header a.rounded-full:hover{background:var(--bk-surface-alt)}
.lz-nav-link,.lz-foot-link{text-decoration:underline transparent 1px;text-underline-offset:8px;transition:text-decoration-color .2s,color .2s}
.lz-nav-link:hover,.lz-foot-link:hover{text-decoration-color:var(--bk-primary);color:var(--bk-ink)}
.lz-locale [aria-pressed=true]{background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important;box-shadow:inset 0 1px 0 rgb(190 205 255/.24)}
.lz-count{animation:lz-count .45s cubic-bezier(.2,.9,.3,1.3)}
@keyframes lz-count{from{transform:scale(.4)}}
.lz-drawer{animation:lz-drawer .38s cubic-bezier(.2,.75,.2,1) both}
@keyframes lz-drawer{from{opacity:0;transform:translateY(-14px)}}
.lz-kinds>:last-child:nth-child(odd){grid-column:span 2}
.lz-kinds>:last-child:nth-child(odd) .lz-well{aspect-ratio:3/1}
.lz-footer{background:color-mix(in srgb,var(--bk-surface) 62%,#00020f);box-shadow:inset 0 14px 30px -14px rgb(0 2 16/.9),inset 0 1px 0 rgb(170 190 255/.14)}
.lz-quiet-button{border-radius:var(--bk-radius-input);background:var(--bk-surface-alt);box-shadow:inset 0 1px 0 rgb(190 205 255/.2)}
.lz-round{border-radius:50%}

.lz-field,${FIELDS}{border:0!important;border-radius:var(--bk-radius-input)!important;background-color:color-mix(in srgb,var(--bk-surface) 60%,#00020f)!important;color:var(--bk-ink)!important;box-shadow:inset 0 2px 7px rgb(0 2 16/.7),inset 0 0 0 1px color-mix(in srgb,var(--bk-ink) 44%,transparent)!important}
${FIELDS}::placeholder{color:var(--bk-ink-soft)!important;opacity:1}
${FIELDS}:focus,${FIELDS}:focus-visible{outline:2px solid var(--bk-primary)!important;outline-offset:1px}
${FIELDS}:-webkit-autofill{-webkit-text-fill-color:var(--bk-ink);-webkit-box-shadow:inset 0 0 0 99px var(--bk-surface-alt)!important}
${ROOT} select option{background:var(--bk-surface-alt);color:var(--bk-ink)}

/* A price is a fact, not a button: pearl, not gold. */
${ROOT} .text-bk-primary.tabular-nums{color:var(--bk-ink)}
${part("pdp_add_to_cart","sticky_cta_bar","cart_summary","order_confirmation")} a[href*="wa.me"]{background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important;box-shadow:inset 0 1px 0 rgb(190 205 255/.2)!important}
${part("pdp_add_to_cart","sticky_cta_bar")} a[href*="wa.me"] svg{filter:none}
[data-trust-style=soft] li{background:none!important;padding-inline:0!important}

/* The order lookup's title and labels, and the row of kinds, start from the
   left in every language unless told. */
${ROOT}:has([data-reads=rtl]) [data-section-type=order_tracker] :is(h1,label,div:has(>h1)){text-align:right;align-items:flex-end}
${ROOT}:has([data-reads=rtl]) [data-category-links]{direction:rtl}
${ROOT} [data-category-links]{justify-content:flex-start}
/* The notice bar's line is shorter than a wide screen, so there it stands still. */
@media (min-width:768px){${ROOT} .animate-marquee{animation:none}${ROOT} div:has(>.animate-marquee){text-align:center}}

.lz-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;overflow:hidden;border-radius:6px;background:color-mix(in srgb,var(--bk-surface) 60%,#00020f);box-shadow:inset 0 4px 12px rgb(1 4 20/.7),inset 0 -1px 0 rgb(170 190 255/.26)}
${ROOT}:has([data-reads=rtl]) .lz-facts *{text-align:right}
.lz-facts>*:last-child:nth-child(odd){grid-column:span 2}

${part("pdp_gallery")} .bento-card::after{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;border-radius:inherit;box-shadow:inset 0 4px 14px rgb(1 4 20/.6),inset 0 -1px 0 rgb(170 190 255/.26)}
/* A computer screen: the photos on the reading side, everything the shopper
   decides with beside them. The gallery floats, so a long description never
   stretches the photos and a short one leaves no holes. */
@media (min-width:1024px){
[data-section-type=pdp_info_block] h1{font-size:50px!important}
${part("pdp_add_to_cart")} .fixed{display:none}
${ROOT}{--lz-box:min(var(--look-room),100% - 4rem);--lz-side:calc((100% - var(--lz-box))/2)}
${PHOTOS}{float:right;width:calc(var(--lz-box)*.57);margin-right:var(--lz-side)}
${PHOTOS} .snap-x{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;overflow:visible;padding:0;direction:rtl}
${PHOTOS} .snap-x>*{width:auto}
${PHOTOS} .snap-x>:first-child,${PHOTOS} .snap-x>:last-child:nth-child(even){grid-column:span 2}
${BUY}{width:calc(var(--lz-box)*.37);margin-left:var(--lz-side)}
${ROOT}:has([data-reads=ltr]) div:has(>[data-section-type=pdp_gallery]){float:left;margin:0 0 0 var(--lz-side)}
${ROOT}:has([data-reads=ltr]) div:has(>[data-section-type=pdp_gallery]) .snap-x{direction:ltr}
${ROOT}:has([data-reads=ltr]) div:has(>[data-section-type=pdp_gallery])~div:has(>:is([data-section-type^=pdp_],[data-section-type=trust_strip],[data-section-type=piece_facts],[data-section-type=accordion_richtext],[data-section-type=product_attributes])){margin:0 var(--lz-side) 0 auto}
${PHOTOS}~div:not(:has(>:is([data-section-type^=pdp_],[data-section-type=trust_strip],[data-section-type=piece_facts],[data-section-type=accordion_richtext],[data-section-type=product_attributes]))),${afterPage(":has([data-section-type=pdp_gallery])")}{clear:both}
${BUY} section{max-width:none;padding-inline:0}
${BUY} section>*{max-width:none}
${BUY} [data-trust-style=soft] ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
}

/* The page's lazy wrapper would keep the buy bar inside its own section. */
[data-store-root] div:has(>[data-section-type=pdp_add_to_cart]){content-visibility:visible!important}
@media (min-width:768px){.lz-moment-photo{--lz-far:right;-webkit-mask-image:linear-gradient(to var(--lz-far),transparent,#000 12%);mask-image:linear-gradient(to var(--lz-far),transparent,#000 12%)}.lz-moment-rtl{--lz-far:left}}
@media (prefers-reduced-motion:reduce){.lz-count,.lz-drawer{animation:none}}
`;
