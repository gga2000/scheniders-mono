// =====================================================================
// The catalogue's controls and its search box, dressed for the five looks
// =====================================================================
// Same controls, same behaviour (helpers/catalog-grid): the departments
// become words in the look's title type, the tools plain words beside them,
// the search box one large line, and the filters open in the same sheet the
// + on a card opens. `box` is the look's box around its grid. A look sets
// `--t1-tab` (a department at rest) and `--t1-tab-on` (the open one); the
// sheet takes the add kit's colours (pick.client.tsx). `!important` is for
// the controls' own inline colours.
// =====================================================================

import { lead } from "./title-face";

const catalogue = (box: string): string => `
${box} [data-catalog-grid]>div:first-child{gap:.25rem;margin-bottom:.75rem}
${box} [data-catalog-grid]>div:first-child>.relative{order:-2;margin-bottom:.5rem}
${box} [data-catalog-rail]{order:-1;gap:0 1.375rem;padding-block:0;scrollbar-width:none}
${box}:has(h1) [data-catalog-rail]:not(:has(>:nth-child(3))){display:none}
${box} [data-catalog-rail]::-webkit-scrollbar{display:none}
${box} [data-catalog-rail] button{position:relative;align-items:baseline;min-height:3.25rem;padding:.5rem 0!important;border:0!important;border-radius:0!important;background:none!important;color:var(--t1-tab)!important;font-family:var(--bk-font-display);font-size:1.375rem;font-weight:var(--t1-title-weight,800);line-height:1.5;transition:color .2s}
${box} [data-catalog-rail] button::after{content:"";position:absolute;inset:auto 0 .25rem;height:3px;background:currentColor;scale:0 1;transition:scale .35s cubic-bezier(.2,.7,.2,1)}
${box} [data-catalog-rail] [aria-pressed=true]{color:var(--t1-tab-on)!important}
${box} [data-catalog-rail] [aria-pressed=true]::after{scale:1}
${box} [data-catalog-rail] button>span+span{font-family:var(--bk-font-body);font-size:.8125rem;font-weight:600;opacity:1}
${box} :is([data-catalog-filter-open],[data-catalog-sort]){border:0!important;border-radius:0!important;background:none!important;color:var(--bk-ink)!important;font-size:.9375rem;font-weight:700}
${box} [data-catalog-filter-open]{padding-inline:.5rem}
${box} [data-catalog-sort]{padding-inline:.25rem;cursor:pointer}
${box} [data-result-count]{color:var(--bk-ink)!important;font-size:.9375rem}
${box} [data-clear-filters]{color:var(--bk-ink)!important;font-weight:700}
${box} [data-catalog-search]{padding:.5rem 3.25rem .5rem 3rem;border:0!important;border-bottom:3px solid var(--bk-ink)!important;border-radius:0!important;background:none!important;font-family:var(--bk-font-display)!important;font-size:clamp(1.5rem,6.8vw,2rem);font-weight:var(--t1-title-weight,800);line-height:1.6}
${box} .relative:has(>[data-catalog-search])>span{inset-inline-start:0;color:var(--bk-ink)!important}
${box} .relative:has(>[data-catalog-search])>span .material-symbols-outlined{font-size:2.125rem}
${box} [data-catalog-search]::placeholder{color:var(--t1-tab);opacity:1}
${box} [data-catalog-search-clear]{inset-inline-end:0;color:var(--bk-ink)!important;font-size:2rem}
${box} [data-catalog-filter-sheet]{border-radius:var(--t1-r-sheet,0) var(--t1-r-sheet,0) 0 0!important;background:var(--t1-sheet,var(--bk-surface))!important}
${box} [data-catalog-filter-sheet]::backdrop{background:color-mix(in srgb,var(--t1-veil,var(--bk-ink,#000)) 55%,transparent)}
${box} [data-catalog-filter-sheet] .border-b,${box} [data-catalog-filter-sheet] .border-t{border:0}
${box} [data-catalog-filter-sheet] h2{font-size:1.5rem;font-weight:var(--t1-title-weight,800);line-height:1.35}
${box} [data-catalog-filter-sheet] button[aria-pressed]{min-height:3rem;border:0;border-radius:var(--t1-r,0)!important;background:var(--t1-opt,var(--bk-surface-alt))!important;color:var(--bk-ink)!important;font-size:1rem;font-weight:700}
${box} [data-catalog-filter-sheet] button[aria-pressed=true]{background:var(--t1-on,var(--bk-ink))!important;color:var(--t1-on-text,var(--bk-surface))!important}
${box} [data-catalog-filter-sheet] div:has(>[data-catalog-filter-apply]){gap:0;padding:.5rem 0 0}
${box} [data-catalog-filter-reset]{min-height:4.25rem;padding-inline:1.25rem}
${box} [data-catalog-filter-apply]{min-height:4.25rem;border-radius:0!important;background:var(--t1-go)!important;color:var(--t1-on-go)!important;font-size:1.125rem;font-weight:800;padding-bottom:env(safe-area-inset-bottom,0px)}
${box} [data-catalog-grid]>div>[data-load-more]{grid-column:1/-1;flex-direction:row;justify-content:space-between;height:auto;min-height:4.75rem!important;padding-inline:1rem;border-radius:var(--t1-r,0)!important;background:var(--t1-more,var(--bk-ink))!important;box-shadow:none!important}
${box} [data-load-more]>span{color:var(--t1-on-more,var(--bk-surface))!important}
${box} [data-load-more]>span:nth-child(odd){display:none}
${box} [data-load-more]>span:last-child{order:-1;margin:0;padding:0;background:none!important;font-size:1.375rem;font-weight:800}
${box} [data-shown-of]{margin:0;padding-block:1rem;color:var(--bk-ink)!important;font-size:.9375rem}
@media (min-width:1024px){
${box} [data-catalog-grid]>div:first-child{flex-flow:row wrap;align-items:center;justify-content:space-between;gap:.5rem 2.5rem;margin-bottom:1.25rem}
${box} [data-catalog-grid]>div:first-child>.relative{flex:1 0 100%;margin-bottom:1rem}
${box} [data-catalog-rail]{flex:1 1 0;gap:0 2.25rem;padding-inline:0}
${box} [data-catalog-rail] button{min-height:3.75rem;font-size:1.875rem}
${box} [data-catalog-rail] button:hover{color:var(--t1-tab-on)!important}
${box} [data-catalog-rail] button>span+span{font-size:1rem}
${box} :is([data-catalog-filter-open],[data-catalog-sort],[data-result-count]){font-size:1rem}
${box} div:has(>[data-result-count]){flex:none;gap:1.25rem;margin-inline-start:auto}
${box} [data-catalog-search]{padding-inline:4rem;font-size:3rem}
${box} .relative:has(>[data-catalog-search])>span .material-symbols-outlined{font-size:3rem}
${box} [data-catalog-filter-sheet]{width:28rem;height:100dvh;max-height:none;margin:0 auto 0 0;border-radius:0!important}
${box} [data-catalog-grid]:not([class*=rtl]) [data-catalog-filter-sheet]{margin:0 0 0 auto}
${box} [data-catalog-filter-sheet]>div{height:100%;max-height:none}
${box} [data-catalog-filter-sheet]>div>div:nth-child(2){flex:1}
${box} [data-catalog-grid]>div>[data-load-more]{min-height:7rem!important;padding-inline:2rem}
${box} [data-load-more]>span:last-child{font-size:2.25rem}
}
`;

/** A search that finds nothing: the closest pieces as the look's tiles, and
 *  the shopper's own words to the shop, with the send button and the shop's
 *  WhatsApp as the page's bar. A computer keeps the words in the side panel
 *  the look has everywhere, and the pieces beside it. */
const wish = (box: string): string => {
  const all = `${box} [data-search-wish]`;
  const near = `${all}>div:not(:last-child)`;
  const ask = `${all}>div:last-child`;
  const field = `${ask}>form>div`;
  const send = `${ask}>form>button`;
  return `
${box} [data-catalog-grid]>div:has(>[data-search-wish]){padding-inline:0}
${all}{--g:1rem;max-width:none;margin:0}
${box} [class*=rtl] [data-search-wish]{direction:rtl}
${all} .flex-row-reverse{flex-direction:row}
${all}>p:first-child,${ask}>h2{font-size:1.5rem;font-weight:var(--t1-title-weight,800);line-height:1.4}
${all}>p:first-child{padding:.25rem var(--g) 0}
${near}{margin:0}
${near}>div:first-child{margin:0;padding:.75rem var(--g)}
${near} ul{gap:0}
${near} li{flex:1 1 0;width:auto;min-width:0;background:var(--t1-sheet)}
${near} li:nth-child(even){background:var(--t1-opt)}
${near} li>a{border:0!important;border-radius:0!important;background:none!important}
${near} li>a>div{aspect-ratio:4/5;background:none!important}
${near} li>a>span{container-type:inline-size;padding:.625rem .75rem .75rem}
${near} li>a>span>span:first-child{font-size:.9375rem;font-weight:500;line-height:1.45}
${near} li>a>span>span+span{font-family:var(--bk-font-display);font-size:min(var(--near-price,1.0625rem),100cqi/(var(--chars,6)*.62));line-height:${lead(1.3)}}
${near}>a{max-width:none;margin:0;padding:.75rem var(--g);border:0!important;border-radius:0!important;background:var(--t1-sheet)!important}
${near} a:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-4px;box-shadow:none}
${ask}{display:grid;grid-template-columns:minmax(0,1fr) auto;margin:0;padding:1.5rem var(--g) 0;border-radius:0!important;background:var(--t1-sheet)!important}
${ask}>*,${ask}>form>*{grid-column:1/-1}
${ask}>form{display:contents}
${ask}>h2+p{margin:0 0 .5rem;color:inherit;font-size:1rem;line-height:1.6}
${field}{margin-top:.5rem;border-radius:var(--t1-r,0);background:var(--t1-opt)}
${field}>label{padding:.5rem .75rem 0;font-size:.875rem;font-weight:500;line-height:1.5}
${field}>label>span+span{color:inherit;font-size:inherit}
${field}>:is(textarea,input){margin:0;padding:0 .75rem .625rem;border:0!important;background:none!important;font-size:1.125rem;font-weight:700;line-height:1.6;box-shadow:none}
${field}>input::placeholder{color:color-mix(in srgb,currentColor 70%,transparent);font-weight:500}
${field}:focus-within{outline:3px solid var(--bk-ink);outline-offset:-3px}
${field}>[role=alert]{margin:0;padding:0 .75rem .625rem}
${ask}>form>[role=alert]{order:1;margin:.75rem 0 0;font-size:1rem}
${send},${ask}>a{order:2;align-self:end;min-height:4.25rem;margin-top:1.25rem;border:0!important;border-radius:0!important;box-shadow:none!important}
${send}{grid-column:1;width:auto;margin-inline:calc(var(--g) * -1) 0;background:var(--t1-go)!important;color:var(--t1-on-go)!important;font-size:1.1875rem;font-weight:800}
${ask}:not(:has(>a))>form>button{grid-column:1/-1;margin-inline-end:calc(var(--g) * -1)}
${ask}>a{grid-column:2;width:4.25rem;margin-inline:0 calc(var(--g) * -1);padding:0;gap:0;background:var(--bk-ink)!important;color:var(--bk-surface)!important;font-size:0}
${ask}>a svg{width:1.75rem;height:1.75rem;color:inherit!important}
${ask}>[role=status]{padding-bottom:1.5rem}
${ask}>[role=status] p{color:inherit;font-size:1rem;line-height:1.6}
${ask}>[role=status] p:first-child{font-size:1.25rem;font-weight:800;line-height:1.5}
${ask}>[role=status]+a{grid-column:1/-1;width:auto;margin:0 calc(var(--g) * -1);gap:.75rem;background:var(--t1-opt)!important;color:var(--bk-ink)!important;font-size:1.1875rem}
:is(${send},${ask}>a):focus-visible{outline:3px solid currentColor;outline-offset:-7px}
@media (min-width:768px){${all}{--g:2rem}}
@media (min-width:1024px){
${all}{display:grid;grid-template:auto minmax(0,1fr)/var(--t1-panel,clamp(21.25rem,29vw,32.5rem)) minmax(0,1fr);min-height:max(31rem,100svh - 18.5rem)}
${all}>p:first-child{padding:1.5rem var(--g);background:var(--t1-sheet);font-size:clamp(1.5rem,2vw,2.25rem);text-wrap:balance}
${near}{grid-area:1/2/-1/3;display:flex;flex-direction:column}
${near}>div:first-child{padding:1rem 1.5rem}
${near}>div:first-child>*{font-size:1.125rem}
${near} ul{flex:1}
${near} li>a>div{flex:1;aspect-ratio:auto}
${near} li>a>span{flex:none;padding:1rem 1.25rem 1.25rem}
${near} li>a>span>span:first-child{font-size:1.125rem}
${near}{--near-price:1.5rem}
${ask}{grid-area:2/1;grid-template-rows:repeat(4,auto) minmax(0,1fr);padding:0 var(--g)}
${ask}:has(>form>[role=alert]){grid-template-rows:repeat(5,auto) minmax(0,1fr)}
${ask}:has(>[role=status]){grid-template-rows:auto minmax(0,1fr)}
${send},${ask}>a{min-height:5.25rem}
${send}{font-size:1.375rem}
${ask}>a{width:5.25rem}
}
`;
};

export const catalogCss = (box: string): string => `${catalogue(box)}${wish(box)}`;
