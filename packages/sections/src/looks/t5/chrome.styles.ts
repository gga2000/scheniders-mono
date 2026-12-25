// The bar, the menu and the foot of the t5 looks. The bar's ground is the
// store's second colour, which is also the wall of the opening photo.
export const CHROME_CSS = `
.t5-head{position:relative;z-index:50;background:var(--bk-secondary);color:var(--bk-on-secondary);padding-top:env(safe-area-inset-top,0px)}
.t5-bar{display:grid;grid-template-columns:5.5rem minmax(0,1fr) 5.5rem;align-items:center;height:60px;padding-inline:.6rem}
.t5-icon{display:grid;place-items:center;width:2.75rem;height:2.75rem}
.t5-tools{display:flex;justify-content:flex-end}
.t5-mark{--t4-bar:13rem;justify-self:center;display:flex;align-items:center;justify-content:center;min-height:2.75rem;max-width:100%;font-family:var(--bk-font-display);font-weight:var(--t4-head,800);font-size:1.6rem;line-height:1.3;text-align:center}
.t5-mark img{height:2.25rem;width:auto;max-width:9rem;object-fit:contain}
.t5-links{display:none}
.t5-cart{position:relative;transition:transform .25s cubic-bezier(.2,.8,.2,1)}
.t5-cart[data-bump]{transform:scale(1.14)}
.t5-cart>span:last-child:not([aria-hidden]){position:absolute;top:0;inset-inline-end:0;display:grid;place-items:center;min-width:1.25rem;height:1.25rem;padding-inline:.25rem;border-radius:99px;background:var(--count5,var(--bk-on-secondary));color:var(--count5-ink,var(--bk-secondary));font-size:.75rem;font-weight:800;line-height:1}
.t5-menu{background:var(--bk-secondary);color:var(--bk-on-secondary)}
.t5-menu .t4-menu-name{font-weight:var(--t4-head,800);font-size:1.6rem}
.t5-menu .t4-menu-cats a{font-weight:var(--t4-head,800);font-size:clamp(2.2rem,10vw,3.25rem);min-height:4rem}
.t5-menu .t4-menu-photo{width:3.6rem;height:3.6rem;border-radius:var(--round-shot,0)}
.t5-foot{position:relative;isolation:isolate;overflow:clip;background:var(--foot5,var(--bk-secondary));color:var(--foot5-ink,var(--bk-on-secondary));padding:3.25rem 1.25rem calc(1.5rem + env(safe-area-inset-bottom,0px))}
.t5-foot-in{position:relative;max-width:84rem;margin-inline:auto}
.t5-foot .t4-foot-name{--t4-wide:min(100vw - 2.5rem,84rem);--t4-foot:clamp(5.5rem,38vw,25rem);font-family:var(--bk-font-display);font-weight:var(--t4-head,800);line-height:var(--line5,1.16);color:var(--name5,inherit);text-wrap:balance;overflow-wrap:anywhere}
.t5-foot-row{display:grid;gap:2.25rem;margin-top:1.5rem}
.t5-foot-say{font-size:1.1875rem;line-height:1.7;margin-bottom:1.1rem}
.t5-foot-reach{display:flex;flex-direction:column;align-items:flex-start;gap:.35rem}
.t5-foot-wa{display:inline-flex;align-items:center;gap:.65rem;min-height:3.25rem;padding-inline:1.5rem;border-radius:var(--round5,99px);background:var(--wa5,var(--foot5-ink,var(--bk-on-secondary)));color:var(--wa5-ink,var(--foot5,var(--bk-secondary)));font-weight:700}
.t5-foot-tel{display:inline-flex;align-items:center;min-height:2.75rem;font-size:1.0625rem;font-weight:600;font-variant-numeric:tabular-nums}
.t5-foot-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.5rem 1.25rem}
.t5-foot-cols h3{font-weight:800;font-size:1.0625rem;line-height:1.6;padding-bottom:.35rem}
.t5-foot-cols a{display:flex;align-items:center;min-height:2.75rem;opacity:.88}
@media (hover:hover){.t5-foot-cols a:hover,.t5-links a:hover{opacity:1;text-decoration:underline;text-underline-offset:.4em;text-decoration-thickness:2px}}
.t5-foot .t4-foot-extras{margin-top:1.75rem}
.t5-foot-rights{margin-top:1.75rem;font-size:.875rem;opacity:.8}
@media (min-width:900px){
.t5-bar{display:flex;gap:.5rem;height:64px;padding-inline:max(2rem,calc((100vw - 84rem)/2))}
.t5-toggle{display:none}
.t5-mark{--t4-bar:42rem;font-size:1.9rem;text-align:start;margin-inline-end:2rem}
.t5-links{display:flex;gap:1.75rem;flex:1;font-weight:600;font-size:1rem}
.t5-links a{display:inline-flex;align-items:center;min-height:2.75rem;white-space:nowrap}
.t5-foot{padding:5rem 2.5rem 2rem}
.t5-foot-row{grid-template-columns:minmax(0,1.1fr) minmax(0,1.6fr);gap:4rem;margin-top:2.5rem}
.t5-foot-cols{grid-template-columns:repeat(3,minmax(0,1fr))}
.t5-foot-say{font-size:1.375rem;max-width:22rem}
}
@media (prefers-reduced-motion:reduce){.t5-cart{transition:none}}
`;
