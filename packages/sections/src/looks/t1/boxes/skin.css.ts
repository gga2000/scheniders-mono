// The Boxes skin for the pages the shared sections draw (product, cart,
// checkout, search, thank-you, tracking, policies). The header hoists it, so
// it exists only in a store that wears the look. No behaviour, only dress:
// halved corners, the page's own type, and the product page as one open box.
// Corners follow the merchant's kit: half of whatever radius it holds.

const PDP = (type: string) => `[data-store-root] > div:has(> [data-section-type=${type}])`;
/** The rest of the reading column, under the front. */
const BESIDE = ["box_inside", "trust_strip", "product_attributes", "accordion_richtext"];
/** What stands beside the photo on a computer: the front of the open box. */
const FRONT = ["pdp_info_block", "pdp_variants", "pdp_add_to_cart"];
const front = (tail = "") => FRONT.map((t) => PDP(t) + tail).join(",");

export const BOXES_SKIN_CSS = `
[data-store-root]{--bx-card:calc(var(--bk-radius-card)/2);--bx-input:calc(var(--bk-radius-input)/2)}
[data-store-root] .schn-section{--bk-radius-card:var(--bx-card);--bk-radius-input:var(--bx-input);--bk-radius-pill:var(--bx-input)}
[data-store-root] .schn-section .rounded-full{border-radius:var(--bx-input)}
[data-store-root]:has([data-boxes-header=rtl]) .schn-section [class*="tracking-"]{letter-spacing:0}
[data-store-root] ::selection{background:var(--bk-primary);color:var(--bk-on-primary)}

/* The top line stands still while its words fit. */
[data-section-type=announcement_bar]>div{border:0!important;background:var(--bk-surface-alt)!important;padding-block:5px}
[data-section-type=announcement_bar] span{font-family:var(--bk-font-body);font-size:13px;letter-spacing:0}
[data-section-type=announcement_bar] .animate-marquee:not(:has(>span>span:nth-child(3))){display:flex;justify-content:center;animation:none}
[data-section-type=announcement_bar] .animate-marquee:not(:has(>span>span:nth-child(3)))>span+span,
[data-section-type=announcement_bar] .animate-marquee:not(:has(>span>span:nth-child(3)))>span>span:last-child>[aria-hidden]{display:none}
[data-section-type=announcement_bar] [aria-hidden]{font-size:9px}
@media(min-width:1024px){
[data-section-type=announcement_bar] .animate-marquee:not(:has(>span>span:nth-child(5))){display:flex;justify-content:center;animation:none}
[data-section-type=announcement_bar] .animate-marquee:not(:has(>span>span:nth-child(5)))>span+span,
[data-section-type=announcement_bar] .animate-marquee:not(:has(>span>span:nth-child(5)))>span>span:last-child>[aria-hidden]{display:none}
}

/* The language control on the dark lid. */
[data-boxes-header] [role=group]{background:color-mix(in srgb,var(--bk-on-primary) 14%,transparent)!important}
[data-boxes-header] [role=group] button{font-weight:600;color:inherit!important}
[data-boxes-header] [role=group] button[aria-pressed=true]{background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important}
[data-boxes-header] .boxes-sheet [role=group]{background:var(--bk-surface)!important}
[data-boxes-header] .boxes-sheet [role=group] button[aria-pressed=true]{background:var(--bk-primary)!important;color:var(--bk-on-primary)!important}
@keyframes boxes-sheet{from{transform:translateY(-14px);opacity:0}}
@keyframes boxes-count{from{transform:scale(1.5)}}
.boxes-sheet{animation:boxes-sheet .28s cubic-bezier(.2,.8,.2,1)}
.boxes-count{animation:boxes-count .3s cubic-bezier(.2,.8,.2,1)}

/* The product page: the photo inside the open box, its label in front. */
[data-section-type=pdp_gallery]>section{max-width:calc(36rem + 32px);margin:0 auto;padding:18px 16px 0}
[data-section-type=pdp_gallery]>section::before{content:"";position:relative;z-index:2;display:block;height:24px;margin:8px -4px -3px;border-radius:2px;background:color-mix(in srgb,var(--bk-primary) 86%,var(--bk-surface));box-shadow:0 7px 10px -3px rgb(0 0 0/.38);transform-origin:0 100%;transform:rotate(-2.4deg)}
[data-store-root]:has([data-boxes-header=rtl]) [data-section-type=pdp_gallery]>section::before{transform-origin:100% 100%;transform:rotate(2.4deg)}
[data-section-type=pdp_gallery] .bento-card{max-width:none;border:10px solid var(--bk-primary)!important;border-bottom:0!important;border-radius:0!important;box-shadow:none!important;background:var(--bk-surface)!important}
[data-section-type=pdp_gallery] .bento-card::after{content:"";position:absolute;inset:0;box-shadow:inset 0 14px 14px -11px rgb(0 0 0/.5);pointer-events:none}
[data-section-type=pdp_gallery] section>div:nth-child(n+2):not(.bento-card){margin-top:0;padding:10px 10px 0;max-width:none;background:var(--bk-primary)}
[data-section-type=pdp_gallery] section>div:nth-child(n+2) button{border-width:2px!important;border-color:transparent!important;box-shadow:none!important}
[data-section-type=pdp_gallery] section>div:nth-child(n+2) button[aria-pressed=true]{border-color:var(--bk-surface-alt)!important}
${front(">*>section")}{max-width:calc(36rem + 32px);margin:0 auto;padding:0 16px}
${front(">*>section>div")}{max-width:none;border:solid var(--bk-primary);border-width:0 10px;background:var(--bk-surface-alt);padding:14px 16px}
/* The page's lazy wrapper would keep the buy bar inside its own section. */
${PDP("pdp_add_to_cart")}{content-visibility:visible!important}
${PDP("pdp_info_block")}>*>section>div{border-top-width:10px;padding-top:18px}
${PDP("pdp_info_block")} h1{font-size:30px;font-weight:700;line-height:1.25}
${PDP("pdp_info_block")} h1+div bdi:first-child{font-size:34px;font-weight:700}
${PDP("pdp_variants")}>*>section>div{padding-block:4px 0;gap:16px}
${PDP("pdp_variants")} .flex-wrap{gap:6px}
${PDP("pdp_variants")} [data-axes-stock]:empty{display:none}
${PDP("pdp_variants")} [data-axis-value]{min-width:46px;border-width:1.5px;font-family:var(--bk-font-display);font-size:20px;opacity:1}
${PDP("pdp_variants")} [data-axis-value]:has(>span){font-family:var(--bk-font-body);font-size:15px}
${PDP("pdp_variants")} [data-axis-value]:not(:disabled):not([aria-pressed=true]){border-color:color-mix(in srgb,var(--bk-ink) 45%,transparent)!important}
${PDP("pdp_variants")} [data-axis-value]:disabled{color:var(--bk-ink-soft)!important;font-weight:400;border-style:dashed;text-decoration-color:var(--bk-danger)}
${PDP("pdp_add_to_cart")}>*>section>div{border-bottom-width:10px;border-radius:0 0 3px 3px;padding-bottom:18px;box-shadow:0 16px 14px -13px rgb(0 0 0/.5)}
[data-store-root] .schn-section button.font-display,[data-store-root] .schn-section a.font-display{font-weight:600;letter-spacing:0}

/* The cart is a box of its own, the sums the label of a blue one. */
:is([data-section-type=cart_line_items],[data-section-type=cart_summary],[data-section-type=checkout_order_summary],[data-section-type=order_confirmation]) .rounded-bk-card.border-bk{border:8px solid var(--bk-accent);border-top-width:14px;background:var(--bk-surface-alt)}
[data-section-type=cart_line_items] ul.rounded-bk-card.border-bk{border-color:var(--bk-primary)}
[data-section-type=cart_line_items] .rounded-bk-input.border-bk{background:var(--bk-surface-alt);border-color:color-mix(in srgb,var(--bk-ink) 45%,transparent)}
/* Everything meant to be read is printed on a paper label. */
:is([data-section-type=accordion_richtext],[data-section-type=faq_contact_split]) .divide-y{border:0;padding-inline:16px;border-radius:3px;background:var(--bk-surface-alt)}
[data-section-type=policy_content] article,[data-section-type=order_tracker]>section>div{border:0!important;border-top:14px solid var(--bk-primary)!important;border-radius:3px;background:var(--bk-surface-alt)!important}
[data-store-root]:has([data-boxes-header=rtl]) [data-section-type=order_tracker] div:has(>h1){align-items:flex-end;text-align:right}
[data-section-type=checkout_form] :is(input,select,textarea){border-color:color-mix(in srgb,var(--bk-ink) 55%,transparent)}
@media(min-width:1024px){
${PDP("pdp_gallery")}{float:left;width:50%;padding:30px 0 56px max(32px,calc(50vw - 36rem))}
${front()}{margin-left:50%;padding-right:max(32px,calc(50vw - 36rem))}
[data-store-root]:has([data-boxes-header=rtl]) > div:has(> [data-section-type=pdp_gallery]){float:right;padding:30px max(32px,calc(50vw - 36rem)) 56px 0}
${FRONT.map((t) => `[data-store-root]:has([data-boxes-header=rtl]) > div:has(> [data-section-type=${t}])`).join(",")}{margin:0 50% 0 0;padding:0 0 0 max(32px,calc(50vw - 36rem))}
[data-section-type=pdp_gallery]>section{max-width:none;padding:0}
[data-section-type=pdp_gallery] .bento-card{border-width:16px!important;border-bottom:16px solid var(--bk-primary)!important}
[data-section-type=pdp_gallery]:has(section>div:nth-child(n+2)) .bento-card{border-bottom:0!important}
[data-section-type=pdp_gallery] section>div:nth-child(n+2):not(.bento-card){padding:12px 16px 16px;border-radius:0 0 3px 3px}
${front(">*>section")}{max-width:none;padding:0}
${front(">*>section>div")}{border-width:0 16px 0;padding-inline:28px}
[data-store-root] > div:has(> [data-section-type=pdp_info_block]){padding-top:59px!important}
${PDP("pdp_info_block")}>*>section>div{border-top-width:16px;padding-top:30px}
${PDP("pdp_info_block")} h1{font-size:44px;line-height:1.15}
${PDP("pdp_info_block")} h1+div bdi:first-child{font-size:42px}
${PDP("pdp_variants")}>*>section>div{padding-block:10px 4px}
${PDP("pdp_add_to_cart")}>*>section>div{border-bottom-width:16px;padding-bottom:30px}
${BESIDE.map((t) => `${PDP("pdp_add_to_cart")} ~ div:has(> [data-section-type=${t}])`).join(",")}{margin-left:50%;padding-right:max(32px,calc(50vw - 36rem));padding-left:28px}
${BESIDE.map((t) => `[data-store-root]:has([data-boxes-header=rtl]) > div:has(> [data-section-type=pdp_add_to_cart]) ~ div:has(> [data-section-type=${t}])`).join(",")}{margin:0 50% 0 0;padding:0 28px 0 max(32px,calc(50vw - 36rem))}
${BESIDE.map((t) => `${PDP("pdp_add_to_cart")} ~ div>[data-section-type=${t}]>*`).join(",")}{max-width:none;padding-inline:0}
${BESIDE.map((t) => `${PDP("pdp_add_to_cart")} ~ div>[data-section-type=${t}]>*>*`).join(",")}{max-width:none}
${PDP("pdp_add_to_cart")} ~ div:has(> [data-section-type=product_grid]){clear:both}
}
@media(prefers-reduced-motion:reduce){.boxes-sheet,.boxes-count{animation:none}}
`;
