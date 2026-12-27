import { T4_ROOT, RTL } from "./base.styles";

// The product page these looks share. The page's sections are siblings in
// the page's <main>, which draws no box, so on a computer the store root
// becomes the grid, the way the storefront's own cart page does it: the
// photo on the side reading starts from, and the name, price and button
// beside it.
export const PDP = `${T4_ROOT}:has(>main>div>[data-section-type=pdp_info_block])`;
const SIDE = ["pdp_info_block", "pdp_variants", "pdp_add_to_cart", "gift_flow", "accordion_richtext"]
  .map((type) => `[data-section-type=${type}]`)
  .join(",");

const BUY_ROW = "[data-section-type=pdp_add_to_cart] section>div>div";
const BUY = `${T4_ROOT} ${BUY_ROW}`;
const BAR = `${T4_ROOT} [data-section-type=pdp_add_to_cart] .fixed`;

const BLANK = `${T4_ROOT} [data-section-type=pdp_gallery] .bento-card:has(>[data-name-letter])`;

// A shop's names run from one word to a whole sentence. `--t4-name` is the
// size a look sets a short one in; a long one gets smaller, so that it takes
// about three lines and the button stays near. `--t4-room` is the width it
// has times the lines it may take.
// The quantity and the button stand in one row, so the button is in sight
// sooner; the WhatsApp button has the row under it. On a phone a second
// button waits at the foot of the screen while that row is out of sight: the
// page skips drawing sections it can't see, and a section that may be skipped
// holds its fixed parts inside itself, so this one never is.
// A product with no photo has the first letter of its name in that place, on
// the look's own colour (`--t4-blank`), and on a phone it takes less of the
// screen (`--t4-blank-shape`). One that is sold out is not counted or bought,
// so its button is only a sign.
export const PRODUCT_PAGE_CSS = `
${T4_ROOT}{--t4-room:min(222vw,90rem)}
${T4_ROOT} [data-section-type=pdp_info_block] h1{font-size:min(var(--t4-name),max(1.75rem,calc(var(--t4-room)/var(--name-ems,1))))}
@media (min-width:1024px){${T4_ROOT}{--t4-room:86rem}}
${BUY}{flex-flow:row wrap;align-items:stretch;gap:.6rem}
${T4_ROOT}${RTL} ${BUY_ROW}{flex-direction:row-reverse}
${T4_ROOT}${RTL} [data-section-type=pdp_add_to_cart] :is(button,a){direction:rtl}
${BUY}>div{flex:none}
${BUY}>div>span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
${BUY}>div>div{height:100%}
${BUY}>button{flex:1;min-width:9rem;min-height:3.9rem;padding-inline:1rem}
${BUY}>:is(a,fieldset,:has(select)){flex:1 0 100%}
${BUY}>a{border-color:transparent!important;background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important}
${BAR}{padding:.6rem 1rem calc(.6rem + env(safe-area-inset-bottom,0px));border:0!important;box-shadow:0 -1rem 2rem -1.4rem rgb(0 0 0/.45);background:var(--bk-surface)}
${BAR} button{min-height:3.5rem}
@media (min-width:1024px){${BAR}{display:none}}
${BUY}>[data-choose-first]{flex:1 0 100%;font-size:1rem;font-weight:700}
${BUY}>button:disabled{background:none!important;border:1.5px solid color-mix(in srgb,currentColor 26%,transparent)!important;color:var(--bk-ink)!important;cursor:default}
${BUY}>button:disabled>:first-child{display:none}
${BUY}:has(>button:disabled)>div:not(:has(select)),${BAR}:has(button:disabled){display:none}
${BLANK}{background:var(--t4-blank,var(--bk-surface-alt))!important}
@media (max-width:1023px){${BLANK}{aspect-ratio:var(--t4-blank-shape,4/3)!important}}
${T4_ROOT} [data-variant-picker] button{min-height:3rem;padding-inline:1.15rem;font-size:1rem}
${T4_ROOT} [data-variant-picker] button[aria-pressed=false]{border-color:transparent!important;background-color:var(--bk-surface-alt)!important}
@media (max-width:1023px){${T4_ROOT} [data-section-type=pdp_gallery] .bento-card+div{padding:.25rem 1.1rem}}
@media (max-width:899px){${PDP} [data-section-type=product_grid] :is(.t4s-grid,.t4m-grid,.t4w-grid,.t4n-grid)>:last-child:nth-child(odd):not(:first-child){display:none}}
@media (min-width:1024px){
${PDP}{display:grid;align-content:start;grid-template-columns:[full-start] minmax(1rem,1fr) [photo-start] minmax(0,38rem) [photo-end] 3.5rem [side-start] minmax(0,28rem) [side-end] minmax(1rem,1fr) [full-end]}
${PDP}${RTL}{grid-template-columns:[full-start] minmax(1rem,1fr) [side-start] minmax(0,28rem) [side-end] 3.5rem [photo-start] minmax(0,38rem) [photo-end] minmax(1rem,1fr) [full-end]}
${PDP}>*,${PDP}>main>*{grid-column:full;min-width:0}
${PDP}>main>div:has(>:is(${SIDE})){grid-column:side}
${PDP}>main>div:has(>[data-section-type=pdp_gallery]){grid-column:photo;grid-row:span 60;align-self:start;padding-block:2.5rem}
${PDP}>main>div:has(>[data-section-type=accordion_richtext]){grid-row:span 60}
${PDP} [data-section-type=accordion_richtext] section{padding-inline:1rem}
${PDP}>main>div:has(>[data-section-type=pdp_info_block]){padding-top:3.5rem}
${PDP} [data-section-type=pdp_gallery] .bento-card{max-width:min(100%,calc((100svh - 12rem)*var(--t4-photo,1)))}
}
`;

/** On a computer, one look's photo runs to the edge of the screen on the
 *  side the page is read from. `look` is that look's own store root. */
export const photoToEdge = (look: string) => `
${look}${PDP}>main>div:has(>[data-section-type=pdp_gallery]){grid-column:full-start/photo-end;padding-block:0}
${look}${PDP}${RTL}>main>div:has(>[data-section-type=pdp_gallery]){grid-column:photo-start/full-end}
`;
