// «سلة»: the neighbourhood market. A striped awning over every page, goods
// standing on shelves with yellow price labels clipped to the edge, and a
// till receipt at the end.
const AWNING = "repeating-linear-gradient(90deg,var(--bk-primary) 0 1.75rem,var(--bk-surface) 1.75rem 3.5rem)";
const VALANCE = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 20'><path d='M0 0H28V6A14 14 0 0 1 0 6Z'/></svg>")}")`;
const ZIGZAG = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 8'><path d='M0 8L8 0L16 8Z'/></svg>")}")`;

/** A yellow shelf label: the price large, the currency beside it. */
export const LABEL_CSS = `
.t4m-label{display:inline-flex;align-items:baseline;gap:.4rem;background:var(--bk-secondary);color:var(--bk-on-secondary);font-family:var(--bk-font-display);font-weight:800;font-size:1.3rem;line-height:1;padding:.45rem .55rem .4rem;border-radius:.2rem;white-space:nowrap}
.t4m-label small{font-size:.55em;font-weight:600}
.t4m-label s{font-size:.62em;font-weight:500;opacity:.75}
`;

export const SELLA_CSS = `${LABEL_CSS}
.t4m-head{position:relative;z-index:50;background:var(--bk-surface);color:var(--bk-ink)}
.t4m-head::before{content:"";display:block;height:calc(1.1rem + env(safe-area-inset-top,0px));background:${AWNING}}
.t4m-valance{position:absolute;inset-inline:0;top:calc(1.1rem + env(safe-area-inset-top,0px));height:1.25rem;background:${AWNING};-webkit-mask:${VALANCE} 0 0/1.75rem 1.25rem repeat-x;mask:${VALANCE} 0 0/1.75rem 1.25rem repeat-x;pointer-events:none}
.t4m-bar{display:grid;grid-template-columns:auto 1fr auto;grid-template-areas:"n n n" "m s c";align-items:center;gap:.4rem .5rem;padding:1.5rem 1rem .5rem}
/* on a phone the awning and the name roll up and leave one row: menu,
   search and basket (the wrapper's own top is set inline) */
@media (max-width:899px){[data-section-type=site_header]:has(.t4m-head){top:calc(-5.6rem - env(safe-area-inset-top,0px))!important}.t4m-head{border-bottom:1px solid var(--bk-divider)}}
.t4m-mark{grid-area:n;justify-self:center;font-family:var(--bk-font-display);font-weight:900;font-size:1.95rem;line-height:1.3;height:3rem;display:flex;align-items:center;color:var(--bk-primary)}
.t4m-mark img{height:2.5rem;width:auto;max-width:9rem;object-fit:contain}
.t4m-toggle{grid-area:m;width:2.75rem;height:2.75rem;display:grid;place-items:center;margin-inline-start:-.6rem}
.t4m-cart{grid-area:c;position:relative;display:inline-flex;align-items:center;gap:.45rem;min-height:2.75rem;padding-inline:.9rem;border-radius:.65rem;background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700;font-variant-numeric:tabular-nums;transition:transform .25s cubic-bezier(.2,.8,.2,1)}
.t4m-cart[data-bump]{transform:translateY(3px)}
.t4m-search{grid-area:s;min-width:0;display:flex;align-items:center;gap:.5rem;min-height:3rem;padding-inline:.75rem;border-radius:.65rem;background:var(--bk-surface-alt);color:var(--bk-ink-soft)}
.t4m-search input{flex:1;min-width:0;background:none;border:0;outline:0;font-size:1rem;color:var(--bk-ink);min-height:3rem}
.t4m-search:focus-within{box-shadow:0 0 0 2px var(--bk-primary)}
.t4m-search input::placeholder{color:var(--bk-ink-soft)}
.t4m-links{display:none}
@media (min-width:900px){.t4m-bar{grid-template-columns:auto auto auto 1fr auto;grid-template-areas:"m n l s c";gap:1.25rem;max-width:80rem;margin-inline:auto;padding:1.9rem 2rem 1rem}.t4m-links{grid-area:l;display:flex;gap:1.25rem;font-weight:500}.t4m-links a{display:inline-flex;align-items:center;min-height:2.75rem}.t4m-links a:hover{color:var(--bk-primary)}.t4m-mark{font-size:1.8rem;height:auto;min-height:2.75rem}}
.t4m-menu .t4-menu-cats a{font-weight:800;font-size:clamp(1.6rem,7vw,2.5rem)}
.t4m-menu .t4-menu-photo{border-radius:.5rem}

.t4m-grid{display:grid;grid-template-columns:1fr 1fr;gap:0;border-top:1px solid var(--bk-divider)}
.t4m-card{position:relative;display:flex;flex-direction:column;padding:.75rem .85rem 1rem;color:var(--bk-ink);border-bottom:1px solid var(--bk-divider);height:100%}
.t4m-grid>*:nth-child(odd){border-inline-end:1px solid var(--bk-divider)}
.t4m-shot{position:relative;aspect-ratio:1}
.t4m-shot img{mix-blend-mode:multiply;filter:brightness(1.06)}
.t4m-card h3{font-weight:500;font-size:1rem;line-height:1.55;margin-top:.35rem;flex:1}
.t4m-card h3 a::after{content:"";position:absolute;inset:0}
.t4m-row{display:flex;align-items:center;justify-content:space-between;gap:.35rem;margin-top:.6rem;min-height:2.85rem;flex-wrap:wrap}
.t4m-act{position:relative;z-index:1;margin-inline-start:auto}
.t4m-act [data-catalog-add],.t4m-act [data-catalog-stepper],.t4m-act [data-catalog-stepper] button{border-radius:.65rem}
.t4m-act>a{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:.9rem;border-radius:.65rem;background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700}
.t4m-act-out{font-weight:600;color:var(--bk-ink-soft)}
.t4m-gone .t4m-shot{opacity:.4}
.t4m-heading{padding:1.75rem 0 1rem}
.t4m-heading :is(h1,h2){font-family:var(--bk-font-display);font-weight:900;font-size:clamp(2.1rem,9.5vw,3.75rem);line-height:1.25;text-wrap:balance}
.t4m-heading p{color:var(--bk-ink-soft);line-height:1.7}
section:has(>.t4m-grid-box) .t4m-grid{margin-inline:-1rem}
@media (min-width:900px){.t4m-grid{grid-template-columns:repeat(5,1fr);margin-inline:0!important}.t4m-grid>*{border-inline-end:1px solid var(--bk-divider)}.t4m-grid>*:nth-child(5n+1){border-inline-start:1px solid var(--bk-divider)}.t4m-card{padding:1rem 1.1rem 1.25rem}.t4m-grid:has(>:nth-child(6):last-child){grid-template-columns:repeat(6,1fr)}.t4m-grid>:nth-child(6):last-child{border-inline-start:0}}

.t4m-foot{background:var(--bk-primary);padding:3rem 1.25rem 0;color:var(--bk-ink)}
.t4m-receipt{position:relative;max-width:25rem;margin-inline:auto;background:var(--bk-surface);padding:1.75rem 1.35rem 1.5rem}
.t4m-receipt::before{content:"";position:absolute;inset-inline:0;bottom:calc(100% - 1px);height:.5rem;background:var(--bk-surface);-webkit-mask:${ZIGZAG} 0 0/1rem .5rem repeat-x;mask:${ZIGZAG} 0 0/1rem .5rem repeat-x}
.t4m-receipt>h2{font-family:var(--bk-font-display);font-weight:900;font-size:1.9rem;text-align:center;line-height:1.4}
.t4m-receipt>p{text-align:center;color:var(--bk-ink-soft);line-height:1.7}
.t4m-lines{border-top:2px dashed var(--bk-divider);margin-top:1rem;padding-top:.6rem}
.t4m-lines h3{font-size:.875rem;color:var(--bk-ink-soft);font-weight:500;margin-top:.35rem}
.t4m-lines a,.t4m-lines .t4m-line{display:flex;align-items:baseline;gap:.5rem;min-height:2.5rem;align-items:center;font-weight:500}
.t4m-cols{columns:2;column-gap:1rem}
.t4m-cols>*{break-inside:avoid;padding-bottom:.6rem}
.t4m-lines a:hover{color:var(--bk-primary)}
.t4m-line b{margin-inline-start:auto;font-weight:700;text-align:end}
.t4m-line i,.t4m-lines a i{flex:1;border-bottom:2px dotted var(--bk-divider);min-width:1rem;translate:0 .3rem}
.t4m-total{font-family:var(--bk-font-display);font-size:1.3rem;font-weight:900}
.t4m-rights{background:var(--bk-surface);max-width:25rem;margin-inline:auto;padding:.9rem 1.35rem calc(1.25rem + env(safe-area-inset-bottom,0px));font-size:.8125rem;text-align:center;color:var(--bk-ink-soft)}
@media (min-width:900px){.t4m-foot{padding-top:4.5rem}.t4m-receipt,.t4m-rights{max-width:46rem}.t4m-receipt{padding-inline:2.5rem}.t4m-cols{display:grid;grid-template-columns:repeat(3,1fr);gap:0 2.5rem}.t4m-receipt>h2{font-size:2.75rem}}
@media (prefers-reduced-motion:reduce){.t4m-cart{transition:none}}
`;
