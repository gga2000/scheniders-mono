// The frame of the shop in the five looks: the bar at the top, the menu it
// opens and the end of the page. One layout, painted by each look through
// `--head-ink`, `--head-ground` (what the bar stands on once the page has
// scrolled), `--head-weight`, `--count`, `--on-count`, `--menu`, `--on-menu`,
// `--foot`, `--on-foot`, and the newsletter's button: `--foot-go`,
// `--on-foot-go` and `--foot-r`, its corners.

import { lead } from "./title-face";

const ROOT = "[data-store-root]";

/** The pages whose first part fills the screen and lies under the bar: the
 *  look's own opening, a product on a stage, the thanks and the tracker. When
 *  a shop moves its opening down, or a card for a returning customer stands
 *  before it, the bar has its own ground like on every other page. */
export const pagesOpeningWith = (opening: string, scene: string): string =>
  `${ROOT}:has(>main>div:first-of-type :is(${opening},[data-piece-stage=${scene}][data-poster],[data-dressed=thanks],[data-dressed=track]))`;

/** The line above the bar stands still in the middle; a merchant's own words
 *  there still travel. */
const PROMO = `
${ROOT} [data-section-type=announcement_bar] .font-label{font-family:var(--bk-font-body);font-size:min(.8125rem,3.8vw);font-weight:500;letter-spacing:0;text-transform:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee{display:flex;justify-content:center;animation:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span+span,${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span>span:last-child>[aria-hidden]{display:none}
`;

/** What dims the page behind a panel: the ink, or in a dark shop, where the ink
 *  is light and would lay fog over the page, the shop's own colour near black. */
const VEIL = `${ROOT}[data-bk-scheme=dark]{--t1-veil:color-mix(in srgb,var(--bk-surface) 20%,#000)}`;

const HEAD = `
.t1-head{position:relative;z-index:40;width:100%;padding-top:env(safe-area-inset-top,0px);color:var(--head-ink,var(--bk-ink))}
.t1-head::before{content:"";position:absolute;inset:0;background:var(--head-ground,var(--bk-surface))}
.t1-head-row{position:relative;z-index:30;display:flex;align-items:center;justify-content:space-between;gap:.5rem;height:3.5rem;padding-inline:1rem .375rem}
.t1-head-lead{display:flex;flex:none;align-items:center;min-width:0;max-width:calc(100% - 9rem)}
.t1-head-word{display:flex;align-items:center;gap:.625rem;min-width:2.75rem;min-height:2.75rem;font-weight:var(--head-weight,900)}
.t1-head-word>span{--most:1.875rem;--wide:calc(100vw - 10.5rem);min-width:0;font-size:min(var(--most),var(--wide)/var(--reach)/max(.56,.48*var(--bk-display-wide,1.15)));line-height:1.3}
.t1-head-word>span[data-rows="2"]{--most:1.1875rem;line-height:${lead(1.18)}}
.t1-head-word>img+span{--wide:calc(100vw - 13.75rem)}
.t1-head-word>span>span{display:block;overflow:hidden;margin:-.2em -.12em;padding:.2em .12em;text-overflow:ellipsis;white-space:nowrap}
.t1-head-tools{display:flex;flex:0 1000 auto;min-width:0;align-items:center}
.t1-head-langs{display:flex;flex:0 1 auto;flex-wrap:wrap;justify-content:flex-end;min-width:0;height:2.75rem;overflow:hidden}
.t1-head-langs::before{content:"";height:2.75rem}
.t1-head-ic{position:relative;flex:none;display:inline-grid;place-items:center;min-width:2.75rem;height:2.75rem}
.t1-head-lang{padding-inline:.5rem;font-size:.9375rem;font-weight:700}
.t1-head-ic:focus-visible,.t1-head-word:focus-visible,.t1-head-nav a:focus-visible{outline:3px solid currentColor;outline-offset:-3px}
.t1-head-count{position:absolute;top:.0625rem;inset-inline-start:.0625rem;min-width:1.25rem;height:1.25rem;padding-inline:.25rem;border-radius:var(--t1-r-dot,0);background:var(--count);color:var(--on-count,#fff);font-size:.75rem;font-weight:800;line-height:1.25rem;text-align:center;transition:transform .3s cubic-bezier(.3,1.6,.5,1)}
.t1-head-count[data-bump=true]{transform:scale(1.35)}
.t1-head-nav{display:none}
.t1-head[data-open]{color:var(--on-menu)}
.t1-head[data-open]::before{background:var(--menu)!important;animation:none!important}
.t1-head .t1-menu{background:var(--menu);color:var(--on-menu);padding-bottom:env(safe-area-inset-bottom,0px)}
.t1-menu a:focus-visible,.t1-menu button:focus-visible{outline:3px solid currentColor;outline-offset:-4px}
.t1-menu-word{font-weight:var(--head-weight,900);line-height:${lead(1.16)}}
.t1-menu-photo{background:var(--bk-surface)}
.t1-menu-links{padding-block:1rem}
.t1-menu-links a{min-height:3rem;padding-inline:1rem;font-size:1.25rem;font-weight:600}
.t1-menu-links .font-bk-display{min-height:4.5rem;font-size:2.5rem;font-weight:var(--head-weight,900)}
.t1-menu-end,.t1-menu-langs{gap:0 1.5rem}
.t1-menu-end{padding:0 1rem 1rem;font-weight:700}
.t1-menu-langs{display:flex}
.t1-menu-end :is(a,button){gap:.5rem;min-height:3rem}
.t1-menu-scrim{background:color-mix(in srgb,var(--t1-veil,var(--bk-ink)) 55%,transparent)}
@media (max-width:1023.98px){
.t1-menu-rooms[data-few]+.t1-menu-links a{min-height:4rem;font-family:var(--bk-font-display),sans-serif;font-size:2.25rem;font-weight:var(--head-weight,900)}
}
@media (min-width:1024px){
.t1-head-row{height:4.5rem;padding-inline:2rem 1.25rem}
.t1-head-lead{flex:0 1 auto;max-width:none}
.t1-head-word{flex:none;max-width:24rem}
.t1-head-word>span,.t1-head-word>img+span{--most:2.25rem;--wide:20rem}
.t1-head-word>span[data-rows="2"]{--most:1.5rem}
.t1-head-nav{display:flex;flex-wrap:wrap;overflow:hidden;height:2.75rem;gap:0 1.75rem;margin-inline-start:2.25rem;font-size:clamp(1rem,.8vw,1.375rem);font-weight:500}
.t1-head-nav a{display:inline-flex;align-items:center;height:2.75rem}
.t1-head[data-open] .t1-head-nav{visibility:hidden}
.t1-head-nav a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.4em}
.t1-head-tools{gap:.25rem}
.t1-menu-links{padding-block:1.5rem}
.t1-menu-links a{min-height:3.5rem;padding-inline:2rem;font-size:1.5rem;font-weight:700}
.t1-menu-links a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.3em}
.t1-menu-end{padding:0 2rem 1.5rem}
}
`;

const over = (open: string) => `
${open}>[data-section-type=site_header]{margin-bottom:-3.5rem}
${open} [data-piece-stage][data-poster]{--over:var(--top)}
${open} :is([data-dressed=thanks],[data-dressed=track]){--over:var(--o-top)}
@supports (animation-timeline:scroll()){
${open} .t1-head::before{animation:t1-solid linear both;animation-timeline:scroll(root);animation-range:0 1rem}
}
@keyframes t1-solid{from{opacity:0}}
@media (min-width:1024px){${open}>[data-section-type=site_header]{margin-bottom:-4.5rem}}
`;

const FOOT = `
.t1-foot{overflow:clip;background:var(--foot);color:var(--on-foot)}
.t1-foot a{display:flex;width:fit-content;min-width:2.75rem;align-items:center;min-height:2.75rem;gap:.625rem}
.t1-foot a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.35em}
.t1-foot a:focus-visible{outline:3px solid currentColor;outline-offset:2px}
.t1-foot-main{padding:1.75rem 1rem 2rem;font-size:1rem}
.t1-foot-word{--fit-max:38vw;font-weight:var(--head-weight,900);line-height:${lead(1.24)}}
.t1-foot-word[data-hangs]>.fit:last-child>span>span{padding-bottom:.18em}
.t1-foot-reach{padding-block:.75rem 1.5rem}
.t1-foot-tagline{max-width:24rem;margin-bottom:.5rem;line-height:1.65;text-wrap:balance}
.t1-foot-reach>a{min-height:3.25rem;font-size:min(1.5em,5.4vw);font-weight:800}
.t1-foot-reach>.t1-foot-address{align-items:flex-start;margin-top:.25rem;font-size:1em;font-weight:500;line-height:1.65}
.t1-foot-social{display:flex;flex-wrap:wrap;gap:0 1.5rem;margin-top:.5rem}
.t1-foot-cols{columns:2;column-gap:1rem;margin-bottom:-1.75rem}
.t1-foot-cols>nav{padding-bottom:1.75rem;break-inside:avoid}
.t1-foot-cols h2{margin-bottom:.25rem;font-size:1em;font-weight:800}
.t1-foot-news{padding:0 1rem 2rem}
.t1-foot-news>div{margin-top:0}
.t1-foot-news :is(input,button){border-radius:var(--foot-r,0)}
.t1-foot-news input{background:none!important;color:inherit!important}
.t1-foot-news input:not([aria-invalid]){border-color:color-mix(in srgb,var(--on-foot) 55%,transparent)!important}
.t1-foot-news input::placeholder{color:inherit;opacity:.8}
.t1-foot-news button{background:var(--foot-go)!important;color:var(--on-foot-go)!important}
.t1-foot-end{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.5rem 2rem;padding:1rem 1rem calc(6rem + env(safe-area-inset-bottom,0px));font-size:.875rem}
@media (min-width:1024px){
.t1-foot-main{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:0 clamp(3rem,6vw,8rem);padding:4rem 2rem 3rem;font-size:clamp(1rem,.85vw,1.5rem)}
.t1-foot-word{--fit-max:min(22vw,46svh)}
.t1-foot-reach{padding-block:1.25rem 0}
.t1-foot-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));align-content:end;gap:2.5rem;margin:0}
.t1-foot-cols>nav{padding:0}
.t1-foot-cols h2{font-size:1.125em}
.t1-foot-news{padding-inline:2rem}
.t1-foot-end{padding:1.25rem 2rem 2rem}
}
`;

/** `open`: from `pagesOpeningWith`. */
export const shopCss = (open: string): string => PROMO + VEIL + HEAD + over(open) + FOOT;
