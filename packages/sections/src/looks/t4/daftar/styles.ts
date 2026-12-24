// «دفتر»: a school notebook that became a shop. Squared paper, a red
// margin, coloured dividers, and prices where the page numbers go.

/** Squared paper: thin lines a step apart in the shop's pale tone. */
export const SQUARES =
  "linear-gradient(var(--bk-surface-alt) 1px,transparent 1px) 0 0/1.5rem 1.5rem,linear-gradient(90deg,var(--bk-surface-alt) 1px,transparent 1px) 0 0/1.5rem 1.5rem";

/** The torn ends of a strip of tape. */
export const TORN = "polygon(0 0,3% 25%,0 50%,3% 75%,0 100%,100% 100%,97% 75%,100% 50%,97% 25%,100% 0)";

/** A strip of paper tape. */
export const TAPE_CSS = `
.t4n-tape{position:absolute;z-index:1;width:5.5rem;height:1.6rem;background:color-mix(in srgb,var(--bk-accent) 82%,transparent);clip-path:${TORN};pointer-events:none}
`;

export const DAFTAR_CSS = `${TAPE_CSS}
.t4n-head{position:relative;z-index:50;background:var(--bk-surface);color:var(--bk-ink)}
.t4n-bar{display:flex;align-items:center;gap:.25rem;height:4rem;padding-inline:1rem;padding-top:env(safe-area-inset-top,0px);box-sizing:content-box}
.t4n-mark{font-family:var(--bk-font-display);font-weight:800;font-size:1.65rem;line-height:1.3;display:flex;align-items:center;min-height:2.75rem;margin-inline-end:auto}
.t4n-mark img{height:2.5rem;width:auto;max-width:9rem;object-fit:contain}
.t4n-links{display:none}
.t4n-toggle,.t4n-cart{position:relative;display:grid;place-items:center;width:2.75rem;height:2.75rem}
.t4n-cart b{position:absolute;top:.05rem;inset-inline-start:.05rem;min-width:1.3rem;height:1.3rem;display:grid;place-items:center;padding-inline:.25rem;background:var(--bk-secondary);color:var(--bk-on-secondary);font-size:.8125rem;line-height:1;border-radius:.2rem;font-variant-numeric:tabular-nums;transition:transform .3s cubic-bezier(.2,.8,.2,1)}
.t4n-cart[data-bump] b{transform:translateY(-.3rem) rotate(-8deg)}
.t4n-tabs{display:flex;align-items:flex-end;gap:.2rem;padding-inline:1rem;border-bottom:3px solid var(--bk-ink);overflow-x:auto;scrollbar-width:none}
.t4n-tabs::-webkit-scrollbar{display:none}
.t4n-tabs a{flex:none;display:flex;align-items:center;min-height:2.75rem;padding-inline:1.1rem;font-weight:700;border-radius:.6rem .6rem 0 0;background:var(--c);color:var(--o);transform:translateY(.35rem);transition:transform .25s cubic-bezier(.2,.8,.2,1)}
.t4n-tabs a:hover{transform:none}
.t4n-tabs li:nth-child(4n+1){--c:var(--bk-primary);--o:var(--bk-on-primary)}
.t4n-tabs li:nth-child(4n+2){--c:var(--bk-accent);--o:var(--bk-on-accent)}
.t4n-tabs li:nth-child(4n+3){--c:var(--bk-secondary);--o:var(--bk-on-secondary)}
.t4n-tabs li:nth-child(4n+4){--c:var(--bk-surface-alt);--o:var(--bk-ink)}
@media (min-width:900px){.t4n-bar{height:4.75rem;padding-inline:2.5rem;gap:.5rem}.t4n-mark{font-size:2.1rem}.t4n-links{display:flex;gap:1.5rem;font-weight:600;margin-inline-end:1rem}.t4n-links a{display:inline-flex;align-items:center;min-height:2.75rem}.t4n-links a:hover{color:var(--bk-secondary)}.t4n-tabs{padding-inline:2.5rem}.t4n-tabs a{padding-inline:1.75rem;font-size:1.0625rem}}
.t4n-menu{background:var(--bk-accent);color:var(--bk-on-accent)}
.t4n-menu .t4-menu-cats a{font-weight:800}
.t4n-menu .t4-menu-photo{border-radius:.25rem}

.t4n-grid{display:grid;grid-template-columns:1fr 1fr;gap:1.6rem .8rem;padding-bottom:3rem}
.t4n-card{position:relative;display:flex;flex-direction:column;height:100%;background:repeating-linear-gradient(transparent 0 calc(1.9rem - 1px),var(--bk-surface-alt) calc(1.9rem - 1px) 1.9rem) 0 100%/100% 5.7rem no-repeat,var(--bk-surface);color:var(--bk-ink);box-shadow:0 0 0 1px var(--bk-surface-alt),0 .6rem 1rem -.6rem color-mix(in srgb,var(--bk-ink) 45%,transparent);transition:transform .35s cubic-bezier(.2,.8,.2,1)}
.t4n-grid>*:nth-child(3n+2) .t4n-card{transform:rotate(.9deg)}
.t4n-grid>*:nth-child(3n) .t4n-card{transform:rotate(-.8deg)}
.t4n-card:hover{transform:rotate(0) translateY(-.4rem)!important}
.t4n-shot{position:relative;aspect-ratio:3/4;margin:.55rem .55rem 0;overflow:hidden;background:var(--bk-surface)}
.t4n-card .t4n-tape{top:-.55rem;left:50%;translate:-50% 0;rotate:-3deg}
.t4n-grid>*:nth-child(4n+2) .t4n-tape{background:color-mix(in srgb,var(--bk-secondary) 85%,transparent);rotate:2deg}
.t4n-grid>*:nth-child(4n+3) .t4n-tape{background:color-mix(in srgb,var(--bk-primary) 80%,transparent)}
.t4n-name{flex:1;padding:.45rem .8rem 0;margin-top:.55rem;border-top:2px solid var(--bk-secondary);font-family:var(--bk-font-display);font-weight:700;font-size:1.1rem;line-height:1.9rem}
.t4n-name a::after{content:"";position:absolute;inset:0}
.t4n-row{display:flex;align-items:center;justify-content:space-between;gap:.25rem;min-height:3.8rem;padding-inline:.8rem .55rem}
.t4n-price{font-family:var(--bk-font-display);font-weight:700;font-size:1.2rem;line-height:1.3}
.t4n-price small{font-size:.65em;font-weight:500}
.t4n-price s{display:block;font-size:.75em;font-weight:500;opacity:.75}
/* photos on white paper sink into the page: no box around the thing */
.t4n-shot img{mix-blend-mode:multiply;filter:brightness(1.07)}
.t4n-act{position:relative;z-index:1}
.t4n-act [data-catalog-add],.t4n-act [data-catalog-stepper],.t4n-act [data-catalog-stepper] button{border-radius:.3rem}
.t4n-act>a{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:.8rem;border-radius:.3rem;background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700}
.t4n-act-out{font-weight:700;color:var(--bk-secondary);transform:rotate(-6deg)}
.t4n-gone .t4n-shot{opacity:.45}
.t4n-heading{padding:3.25rem 0 2rem}
.t4n-heading :is(h1,h2){font-family:var(--bk-font-display);font-weight:800;font-size:clamp(2.7rem,12.5vw,6rem);line-height:1.15;text-wrap:balance}
.t4n-heading p{margin-top:.5rem;font-size:1.0625rem;line-height:1.75;max-width:32rem}
@media (min-width:900px){.t4n-grid{grid-template-columns:repeat(4,1fr);gap:2.5rem 1.5rem;padding-bottom:4.5rem}.t4n-heading{padding:5rem 0 2.75rem}.t4n-name{font-size:1.25rem}}

.t4n-foot{position:relative;margin-top:3rem;background:var(--bk-primary);color:var(--bk-on-primary);padding:3.25rem 1.25rem calc(1.75rem + env(safe-area-inset-bottom,0px));padding-inline-start:3.25rem}
.t4n-foot::before{content:"";position:absolute;inset-block:0;inset-inline-start:0;width:1.75rem;background:var(--bk-secondary)}
.t4n-foot-in{max-width:70rem;margin-inline:auto}
.t4n-label{max-width:30rem;background:var(--bk-surface);color:var(--bk-ink);padding:1.25rem 1.1rem 1.4rem;border-radius:.3rem;outline:2px solid var(--bk-secondary);outline-offset:-.5rem}
.t4n-label div{display:flex;align-items:flex-end;gap:.6rem;min-height:2.9rem;margin-inline:.35rem}
.t4n-label dt{flex:none;font-size:.9375rem;color:var(--bk-ink-soft);line-height:1.7}
.t4n-label dd{flex:1;border-bottom:1.5px dotted var(--bk-ink);font-family:var(--bk-font-display);font-weight:700;font-size:1.15rem;line-height:1.6;padding-inline:.25rem}
.t4n-label div:first-child dd{font-size:1.9rem;line-height:1.4}
.t4n-foot-tag{margin-top:1.5rem;font-size:1.0625rem;line-height:1.7}
.t4n-foot-cols{columns:2;column-gap:1rem;margin-top:1.5rem}
.t4n-foot-cols>*{break-inside:avoid;padding-bottom:1.25rem}
.t4n-foot-cols h3{font-family:var(--bk-font-display);font-weight:700;font-size:1.2rem;color:var(--bk-accent)}
.t4n-foot-cols a,.t4n-foot-wa{display:inline-flex;align-items:center;min-height:2.75rem}
.t4n-foot a:hover{text-decoration:underline;text-underline-offset:.35em}
.t4n-foot-rights{margin-top:.75rem;font-size:.875rem}
@media (min-width:900px){.t4n-foot{padding-block:5rem 2rem;padding-inline-start:6rem}.t4n-foot::before{width:3.25rem}.t4n-foot-top{display:grid;grid-template-columns:minmax(0,30rem) 1fr;gap:4rem;align-items:start}.t4n-foot-cols{display:grid;grid-template-columns:repeat(3,1fr);margin-top:0}}
@media (prefers-reduced-motion:reduce){.t4n-card,.t4n-tabs a,.t4n-cart b{transition:none}}
`;
