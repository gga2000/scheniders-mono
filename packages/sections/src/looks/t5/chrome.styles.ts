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
.t5-menu{isolation:isolate;overflow-x:clip;background:var(--menu5,var(--bk-secondary));color:var(--menu5-ink,var(--bk-on-secondary))}
.t5-menu .t4-menu-name{font-weight:var(--t4-head,800);font-size:1.6rem}
.t5-menu .t4-menu-body{flex:none;gap:.75rem;padding-block:min(1.25rem,2svh) 0}
.t5-menu .t4-menu-links:first-child{flex-direction:column;gap:0}
.t5-menu :is(.t4-menu-cats,.t4-menu-links:first-child) a{display:flex;min-height:0;padding-block:.04em;font-family:var(--bk-font-display);font-weight:var(--t4-head,800);font-size:clamp(2.1rem,min(12.4vw,7.2svh),4.4rem);line-height:max(1.27,var(--line5,1.2))}
.t5-menu .t4-menu-links:not(:first-child) a{font-weight:600}
.t5-menu .t4-menu-photo{width:1.15em;height:1.15em;border-radius:min(var(--round-line,0px),.35em)}
.t5-menu-art{--up:min(16rem,58vw);position:relative;z-index:-1;flex:1 1 0;margin:calc(-1*var(--up)) -1.25rem 0;padding-top:var(--up);overflow:hidden;-webkit-mask:linear-gradient(transparent,#000 9rem);mask:linear-gradient(transparent,#000 9rem)}
.t5-menu-art>*{position:absolute;top:var(--up);left:0;width:100%;animation:t5-art-in .7s cubic-bezier(.2,.9,.2,1)}
.t5-menu-art img{display:block;width:100%;height:auto;max-width:none}
.t5-menu-art>.t5-menu-photo{top:calc(var(--up) - var(--from));bottom:0}
.t5-menu-photo img{height:100%;min-height:178.1vw;object-fit:cover;object-position:50% 0}
@keyframes t5-art-in{from{translate:0 5rem}}
.t5-menu .t4-menu-foot{margin:0 -1.25rem calc(-1.25rem - env(safe-area-inset-bottom,0px));padding:.75rem 1.25rem calc(1.25rem + env(safe-area-inset-bottom,0px));background:var(--menu5-foot,var(--bk-secondary));color:var(--menu5-foot-ink,inherit)}
.t5-menu .t4-menu-foot [role=group]{border-radius:var(--round5,99px)!important}
.t5-menu .t4-menu-foot [role=group] button{border-radius:var(--round5,99px)!important;font-size:1rem}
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
.t5-bar{display:flex;gap:.5rem;height:64px;padding-inline:5vw}
.t5-toggle{display:none}
.t5-mark{--t4-bar:42rem;font-size:1.9rem;text-align:start;margin-inline-end:2rem}
.t5-links{display:flex;gap:1.75rem;flex:1;font-weight:600;font-size:1rem}
.t5-links a{display:inline-flex;align-items:center;min-height:2.75rem;white-space:nowrap}
.t5-foot{padding:5rem 2.5rem 2rem}
.t5-foot-row{grid-template-columns:minmax(0,1.1fr) minmax(0,1.6fr);gap:4rem;margin-top:2.5rem}
.t5-foot-cols{grid-template-columns:repeat(3,minmax(0,1fr))}
.t5-foot-say{font-size:1.375rem;max-width:22rem}
}
@media (prefers-reduced-motion:reduce){.t5-cart{transition:none}.t5-menu-art>*{animation:none}}
`;
