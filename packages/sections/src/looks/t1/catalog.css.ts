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

export const catalogCss = (box: string): string => `
${box} [data-catalog-grid]>div:first-child{gap:.25rem;margin-bottom:.75rem}
${box} [data-catalog-grid]>div:first-child>.relative{order:-2;margin-bottom:.5rem}
${box} [data-catalog-rail]{order:-1;gap:0 1.375rem;padding-block:0;scrollbar-width:none}
${box}:has(h1) [data-catalog-rail]:has(>:nth-child(2):last-child){display:none}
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
${box} [data-catalog-filter-sheet]::backdrop{background:color-mix(in srgb,var(--t1-veil,var(--bk-ink)) 45%,transparent)}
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
