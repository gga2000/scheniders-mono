// The page skin: the track's ground, and the off-white panels beside it.
//
// Browsing happens on the red. Buying and reading (the product's details, the
// cart, the order form, tracking, policies, the story) happen on off-white
// with ink text, where red is left free to mean "something is wrong". The
// panel colours are the kit's own, turned round: its paint becomes the
// ground, its dark becomes the text and the button. Only the error and
// success colours have panel values of their own, because the kit's are
// drawn for the red ground.
//
// The header hoists this sheet, so it exists only in a store that wears the
// look. No behaviour, only dress.

import { pageParts } from "../page-parts";

/** Sections that stand on the off-white. */
const PANEL = [
  "pdp_info_block", "pdp_variants", "pdp_add_to_cart", "piece_words", "product_attributes", "accordion_richtext",
  "cart_line_items", "cart_summary", "checkout_form", "checkout_order_summary", "sticky_cta_bar",
  "order_confirmation", "order_tracker", "policy_content", "brand_story", "faq_contact_split",
];
/** Pages that are all panel: the ground itself turns off-white. */
const PANEL_PAGE = ["cart_line_items", "cart_summary", "checkout_form", "order_confirmation", "order_tracker", "policy_content", "brand_story", "faq_contact_split"];
const BUY = ["pdp_info_block", "pdp_variants", "pdp_add_to_cart", "piece_words", "product_attributes", "accordion_richtext"];

const types = (list: string[]) => `:is(${list.map((t) => `[data-section-type=${t}]`).join(",")})`;
const ROOT = "[data-store-root]";
const HAS_PHOTO = ":has([data-section-type=pdp_gallery])";
const PDP = `${ROOT}${HAS_PHOTO}`;
const PDP_PARTS = pageParts(HAS_PHOTO);
const PDP_PARTS_RTL = pageParts(`${HAS_PHOTO}:has(.tk-top[data-rtl])`);
const CALM = `:has(${types(PANEL_PAGE)})`;
const CALM_PAGE = `${ROOT}${CALM}`;

const PANEL_VARS = `--bk-surface:var(--tk-paint);--bk-surface-alt:color-mix(in srgb,var(--tk-paint) 93%,var(--tk-dark));--bk-ink:var(--tk-dark);--bk-primary:var(--tk-dark);--bk-on-primary:var(--tk-paint);--bk-primary-hover:color-mix(in srgb,var(--tk-dark) 88%,var(--tk-paint));--bk-primary-active:color-mix(in srgb,var(--tk-dark) 80%,var(--tk-paint));--bk-primary-soft:color-mix(in srgb,var(--tk-dark) 9%,var(--tk-paint));--bk-primary-disabled:color-mix(in srgb,var(--tk-dark) 45%,var(--tk-paint));--bk-ink-soft:color-mix(in srgb,var(--tk-dark) 78%,var(--tk-paint));--bk-ink-faint:color-mix(in srgb,var(--tk-dark) 62%,var(--tk-paint));--bk-divider:color-mix(in srgb,var(--tk-dark) 24%,var(--tk-paint));--bk-focus-ring:var(--tk-dark);--bk-accent:color-mix(in srgb,var(--tk-dark) 9%,var(--tk-paint));--bk-on-accent:var(--tk-dark);--bk-success:#1b6534;--bk-success-text:var(--bk-success);--bk-ink-on-success:var(--tk-paint);--bk-danger:#b3170f;--bk-danger-text:var(--bk-danger);color:var(--tk-dark);background:var(--tk-paint)`;

export const SKIN_CSS = `
${ROOT}{--tk-ground:var(--bk-surface);--tk-paint:var(--bk-ink);--tk-dark:var(--bk-secondary);--bk-on-primary:var(--bk-secondary)!important;--bk-radius-pill:0px!important}
${ROOT} .rounded-full{border-radius:0}
${ROOT} ::selection{background:var(--tk-dark);color:var(--tk-paint)}
${ROOT} ${types(PANEL)}{${PANEL_VARS}}
${ROOT}>aside{background:var(--tk-dark)!important}
${CALM_PAGE}{background:var(--tk-paint)!important}
${pageParts(CALM)}:has(>[data-section-type=product_grid]){background:var(--tk-ground);border-top:4px solid var(--tk-ground)}
${CALM_PAGE} [data-section-type=trust_strip]{${PANEL_VARS}}
${ROOT} [class*="tracking-"]:is(:lang(ar),:lang(ku),:lang(ckb),:lang(ar) *){letter-spacing:0}
[data-section-type=announcement_bar] .animate-marquee{align-items:center}
[data-section-type=announcement_bar] span{letter-spacing:0;font-size:13px}

/* Product page: the photo runs edge to edge and ends on a lane line; what
   is said about it and how to buy it stand on the panel. */
[data-section-type=pdp_gallery]>section{padding:0}
[data-section-type=pdp_gallery] .bento-card{background:var(--tk-ground)!important;width:100%!important;max-width:none!important;border:0!important;box-shadow:none!important;border-radius:0!important}
[data-section-type=pdp_gallery] .bento-card img[src*="t1_track%2Fp"]{object-fit:contain!important;padding:6%}
[data-section-type=pdp_gallery] section>.flex{gap:0!important;padding:0!important}
[data-section-type=pdp_gallery] section>div:nth-child(n+2):not(.bento-card){max-width:none!important}
${PDP_PARTS}:has(>[data-section-type=pdp_gallery]){border-bottom:4px solid var(--tk-paint)}
${PDP_PARTS}:has(>${types(BUY)}){background:var(--tk-paint)}
/* The page's lazy wrapper boxes in whatever it holds, so the buy bar fixed to
   the bottom of the screen would only show inside its own section. */
${PDP_PARTS}:has(>[data-section-type=pdp_add_to_cart]){content-visibility:visible!important}
[data-section-type=pdp_info_block] h1{font-size:30px;line-height:1.45}
[data-section-type=pdp_info_block] h1+div bdi:first-child{font-size:24px;font-weight:700}
[data-axis-value]{border-width:2px!important;border-color:var(--bk-ink)!important;font-family:var(--bk-font-display);font-weight:800!important;font-size:17px!important;min-width:48px!important}
[data-axis-value]:disabled{border-color:var(--bk-divider)!important;color:var(--bk-ink-faint)!important;opacity:1!important}
[data-axes-stock]:empty{display:none}
[data-section-type=pdp_add_to_cart] .fixed{border-top:4px solid var(--tk-dark)!important;background:var(--tk-paint)!important}
${PDP_PARTS}:has(>${types(BUY)})+div:has(>[data-section-type=product_grid]){border-top:0}
.tk-top{--ln:4px;--paint:var(--bk-ink);position:relative;z-index:40;background:var(--bk-surface);color:var(--paint);border-bottom:var(--ln) solid var(--paint);padding-top:env(safe-area-inset-top,0px)}
.tk-bar{position:relative;z-index:10;display:flex;align-items:center;justify-content:space-between;gap:12px;height:60px;padding-inline:16px 6px;background:var(--bk-surface)}
.tk-brand{display:flex;min-width:0;min-height:44px;align-items:center;gap:10px;font-family:var(--bk-font-display);font-weight:900;font-size:26px;line-height:1.3}
.tk-brand>span:first-of-type{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tk-nav{display:none}
.tk-tools{display:flex;flex:none;align-items:center}
.tk-tool{position:relative;display:inline-flex;width:46px;height:46px;align-items:center;justify-content:center}
.tk-count{position:absolute;top:0;inset-inline-end:-5px;display:inline-flex;min-width:20px;height:20px;align-items:center;justify-content:center;padding-inline:4px;background:var(--bk-primary);color:var(--bk-secondary);font-weight:800;font-size:13px;line-height:1;font-variant-numeric:tabular-nums;transition:transform .15s}
.tk-lang{display:none!important}
.tk-top :focus-visible{outline:3px solid var(--paint);outline-offset:-3px}
.tk-sheet{position:absolute!important;inset-inline:0;top:100%;max-height:calc(100dvh - 60px);overflow-y:auto;background:var(--bk-surface);border-bottom:var(--ln) solid var(--paint)}
.tk-sheet ul>li{border-bottom:var(--ln) solid var(--paint)!important}
.tk-sheet-link{display:flex;min-height:64px;align-items:center;padding-inline:16px;font-family:var(--bk-font-display);font-weight:900;font-size:28px;line-height:1.3}
.tk-sheet>div{border:0!important;padding:10px 12px!important}
.tk-top>[aria-hidden="true"].fixed{background:rgb(0 0 0/.55)!important}
.tk-foot{--ln:4px;--paint:var(--bk-on-secondary,#f7f2e8);background:var(--bk-secondary);color:var(--paint);border-top:var(--ln) solid var(--bk-ink)}
.tk-foot-cell{padding:22px 16px;border-bottom:var(--ln) solid var(--paint);text-align:start}
.tk-foot-tag{font-family:var(--bk-font-display);font-weight:800;font-size:22px;line-height:1.45;max-width:24ch}
.tk-foot-facts{margin-top:14px;font-weight:600;font-size:15px}
.tk-foot-facts li{display:flex;align-items:center;gap:8px;min-height:32px}
.tk-foot-reach{display:grid;gap:8px;margin-top:16px}
.tk-foot-reach a{display:flex;min-height:50px;align-items:center;justify-content:center;gap:8px;font-weight:800;font-size:16px;box-shadow:inset 0 0 0 2px var(--paint)}
.tk-foot-reach a[data-solid]{background:var(--paint);color:var(--bk-secondary)}
.tk-foot-head{margin-bottom:4px;font-family:var(--bk-font-display);font-weight:900;font-size:18px}
.tk-foot-cell ul:not(.tk-foot-facts){display:grid;grid-template-columns:1fr 1fr;column-gap:16px}
.tk-foot-cell li a{display:flex;min-height:44px;align-items:center;font-size:16px}
.tk-foot-extra{display:grid;gap:24px;padding:22px 16px;border-bottom:var(--ln) solid var(--paint);text-align:start}
.tk-foot-map{display:inline-flex;min-height:44px;align-items:center;gap:6px;font-weight:700;text-decoration:underline;text-underline-offset:4px}
.tk-foot-social{display:flex;gap:8px;margin-top:8px}
.tk-foot-social a{display:inline-flex;width:48px;height:48px;align-items:center;justify-content:center;box-shadow:inset 0 0 0 2px var(--paint)}
.tk-foot-name{container-type:inline-size;display:flex;align-items:center;gap:16px;padding:10px 16px 16px;border-bottom:var(--ln) solid var(--paint);overflow:clip}
.tk-foot-name p{font-family:var(--bk-font-display);font-weight:900;font-size:min(200px,calc(92cqw/(var(--len)*.76)));line-height:1.25;text-align:start}
.tk-foot-legal{display:flex;flex-wrap:wrap;gap:4px 24px;padding:14px 16px calc(20px + env(safe-area-inset-bottom,0px));font-size:14px}
.tk-foot :focus-visible{outline:3px solid var(--paint);outline-offset:3px}
@media (min-width:1024px){
[data-section-type=pdp_add_to_cart] .fixed{display:none}
${PDP}{background:var(--tk-paint);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:repeat(8,auto) minmax(0,1fr);grid-auto-flow:dense}
${PDP}>*,${PDP}>main>*{grid-column:1/-1;min-width:0}
${PDP_PARTS}:has(>[data-section-type=pdp_gallery]){grid-column:1;grid-row:auto/span 8;background:var(--tk-ground);border-bottom:0;border-inline-end:6px solid var(--tk-paint)}
${PDP_PARTS}:has(>${types(BUY)}){grid-column:2}
${PDP_PARTS_RTL}:has(>[data-section-type=pdp_gallery]){grid-column:2;border-inline-end:0}
${PDP_PARTS_RTL}:has(>${types(BUY)}){grid-column:1}
[data-section-type=pdp_gallery]{position:sticky!important;top:82px}
[data-section-type=pdp_info_block]{padding-top:28px}
[data-section-type=pdp_info_block] h1{font-size:48px;line-height:1.4}
[data-section-type=pdp_info_block] h1+div bdi:first-child{font-size:32px}
.tk-top{--ln:6px}.tk-foot{--ln:6px}
.tk-bar{height:76px;padding-inline:40px 28px;gap:48px}
.tk-brand{font-size:34px}
.tk-nav{display:flex;flex:1;gap:32px}
.tk-nav a{display:inline-flex;white-space:nowrap;min-height:44px;align-items:center;font-weight:700;font-size:17px}
.tk-nav a:hover{text-decoration:underline;text-decoration-thickness:4px;text-underline-offset:8px}
.tk-menu{display:none}
.tk-lang{display:flex!important;margin-inline-end:12px}
.tk-sheet{max-height:calc(100dvh - 76px)}
.tk-sheet ul{display:grid;grid-template-columns:repeat(3,1fr)}
.tk-sheet-link{padding-inline:40px;min-height:88px}
.tk-sheet>div{display:none}
.tk-foot-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.tk-foot-cell{padding:32px 28px 36px}
.tk-foot-cell+.tk-foot-cell{border-inline-start:var(--ln) solid var(--paint)}
.tk-foot-cell ul:not(.tk-foot-facts){grid-template-columns:1fr}
.tk-foot-cell:first-child{padding-inline-start:40px}
.tk-foot-extra{grid-template-columns:repeat(3,minmax(0,1fr));padding:28px 40px}
.tk-foot-name{padding-inline:40px}
.tk-foot-legal{padding-inline:40px}
}
`;
