/** The menu's bones; colours, type and edges come from each look. */
export const MENU_CSS = `
.t4-menu{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;background:var(--bk-surface);color:var(--bk-ink);padding:calc(.75rem + env(safe-area-inset-top,0px)) 1.25rem calc(1.25rem + env(safe-area-inset-bottom,0px));animation:t4-menu-in .32s cubic-bezier(.2,.8,.2,1)}
.t4-menu-top{display:flex;align-items:center;justify-content:space-between;min-height:3.25rem}
.t4-menu-name{font-family:var(--bk-font-display);font-weight:800;font-size:1.25rem}
.t4-menu-top button{width:2.75rem;height:2.75rem;display:grid;place-items:center}
.t4-menu-body{flex:1;display:flex;flex-direction:column;justify-content:center;gap:2rem;padding-block:1.5rem}
.t4-menu-cats a{display:flex;align-items:center;gap:.75rem;min-height:3.5rem;font-family:var(--bk-font-display);font-size:clamp(1.9rem,8.4vw,3.25rem);font-weight:700;line-height:1.35}
.t4-menu-cats bdi{font-size:.85rem;font-weight:500;opacity:.6;font-variant-numeric:tabular-nums}
.t4-menu-photo{position:relative;width:3.25rem;height:3.25rem;flex:none;overflow:hidden;border-radius:50%}
.t4-menu-links{display:flex;flex-wrap:wrap;gap:.25rem 1.5rem}
.t4-menu-links a{display:inline-flex;align-items:center;min-height:2.75rem;font-size:1.0625rem;font-weight:500}
.t4-menu-foot{display:flex;flex-direction:column;gap:1rem}
.t4-menu-foot>a{display:inline-flex;align-items:center;gap:.6rem;min-height:2.75rem;font-weight:700}
.t4-menu-foot:empty{display:none}
.t4-menu-foot [role=group] button[aria-pressed=false]{color:inherit!important}
@keyframes t4-menu-in{from{opacity:0;transform:translateY(12px)}}
@media (min-width:900px){.t4-menu{inset-block:0;inset-inline-start:auto;inset-inline-end:0;width:min(30rem,100vw);padding-inline:2.25rem}}
@media (prefers-reduced-motion:reduce){.t4-menu{animation:none}}
`;
