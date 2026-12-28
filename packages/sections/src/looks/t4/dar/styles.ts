import { awayFrom, KNOWS_FROM } from "../shell/away-from";
import { titleLines, titleSize } from "../shell/title-size";

// «دار»: a house you walk through. Bare walls, no boxes, no corners, big
// round letters written on the wall itself.
export const DAR_CSS = `
[data-store-root]{--t4-face:.82;--t4d-line:color-mix(in srgb,var(--bk-ink) 22%,transparent)}
.t4d-head{position:relative;z-index:50;color:var(--bk-ink);transition:background-color .35s,color .35s}
.t4d-head[data-over]{margin-bottom:-4rem}
.t4d-head[data-wall=light]{color:color-mix(in srgb,var(--bk-dark) 80%,black)}
.t4d-head[data-wall=dark]{color:var(--bk-light)}
.t4d-head:not([data-wall]){background:var(--bk-surface)}
.t4d-bar{display:flex;align-items:center;gap:1.25rem;height:4rem;padding-inline:1.25rem;padding-top:env(safe-area-inset-top,0px);box-sizing:content-box}
.t4d-mark{--t4-bar:11.2rem;display:flex;align-items:center;gap:.6rem;min-height:2.75rem;font-family:var(--bk-font-display);font-weight:700;font-size:1.75rem;line-height:1.3}
.t4d-mark img{height:2rem;width:auto;max-width:7rem;object-fit:contain}
.t4d-links{display:none;gap:1.75rem;margin-inline-start:2rem;font-size:.95rem}
.t4d-links a{display:inline-flex;align-items:center;min-height:2.75rem;white-space:nowrap}
.t4d-links a:hover{text-decoration:underline;text-underline-offset:.45em;text-decoration-thickness:1px}
.t4d-tools{margin-inline-start:auto;display:flex;align-items:center;gap:.25rem}
.t4d-cart{display:inline-flex;align-items:center;gap:.4rem;min-height:2.75rem;padding-inline:.5rem;font-weight:500}
.t4d-cart b{font-weight:600;font-variant-numeric:tabular-nums;display:inline-block;transition:transform .3s cubic-bezier(.2,.8,.2,1)}
.t4d-cart[data-bump] b{transform:translateY(-.3em)}
.t4d-toggle{width:2.75rem;height:2.75rem;display:grid;place-content:center;gap:.5rem;justify-items:start}
.t4d-toggle i{display:block;height:1.5px;width:1.6rem;background:currentColor}
.t4d-toggle i:last-child{width:1.05rem}
.t4d-menu .t4-menu-cats a,.t4d-menu .t4-menu-name{font-weight:700}
.t4d-menu .t4-menu-cats li{border-bottom:1px solid var(--t4d-line)}
.t4d-menu .t4-menu-cats bdi{margin-inline-start:auto}
@media (min-width:900px){.t4d-bar{padding-inline:2.5rem;height:4.5rem}.t4d-head[data-over]{margin-bottom:-4.5rem}.t4d-links{display:flex}.t4d-mark{--t4-bar:36rem;font-size:2rem}}

section:has(>.t4d-grid-box){padding-inline:0}
.t4d-grid-box>div>a{box-shadow:none!important}
.t4d-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0}
.t4d-card{position:relative;display:flex;flex-direction:column;height:100%;color:var(--bk-ink)}
.t4d-shot{position:relative;aspect-ratio:4/5;overflow:hidden;background:var(--bk-surface-alt)}
.t4d-shot img{transition:transform 1.1s cubic-bezier(.2,.8,.2,1)}
.t4d-card:hover .t4d-shot img{transform:scale(1.035)}
.t4d-grid>*:nth-child(5n+1){grid-column:span 2}
.t4d-grid>*:nth-child(5n+2):last-child,.t4d-grid>*:nth-child(5n+4):last-child{grid-column:span 2}
.t4d-tag{display:grid;gap:.15rem;padding:.9rem 1rem 1.9rem}
.t4d-tag h3{font-family:var(--bk-font-display);font-weight:700;font-size:1.25rem;line-height:1.35;text-wrap:balance}
.t4d-tag [data-t4-price]{display:inline-flex;flex-wrap:wrap;gap:0 .6rem;align-items:baseline;font-size:.98rem}
.t4d-tag small{font-size:.75em}
.t4d-tag s,.t4d-dims{color:var(--bk-ink-soft)}
.t4d-dims{font-size:.8125rem;font-variant-numeric:tabular-nums}
.t4d-grid>*:nth-child(5n+1) .t4d-tag h3{font-size:2rem;line-height:${titleLines(1.25)}}
.t4d-gone .t4d-shot img{opacity:.45}
.t4d-note{position:absolute;inset-block-start:.85rem;inset-inline-start:1rem;font-size:.8125rem;font-weight:500}
.t4d-heading{padding:3.5rem 1rem 1.75rem}
.t4d-heading h1,.t4d-heading h2{font-family:var(--bk-font-display);font-weight:700;font-size:${titleSize("clamp(3.2rem,15.5vw,7rem)", "91vw")};line-height:${titleLines(1.12)};text-wrap:balance}
.t4d-heading p{max-width:34rem;margin-top:.5rem;color:var(--bk-ink-soft);line-height:1.8}
@media (min-width:900px){
.t4d-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-flow:dense}
.t4d-grid>*:nth-child(5n+2):last-child,.t4d-grid>*:nth-child(5n+4):last-child{grid-column:auto}
.t4d-grid>*:nth-child(5n+1){grid-column:span 2;grid-row:span 2}
.t4d-grid>*:nth-child(10n+6){grid-column:3/span 2}
.t4d-grid>*:nth-child(5n+1) .t4d-shot{aspect-ratio:auto;flex:1}
.t4d-grid>*:nth-child(5n+1):last-child{grid-column:1/-1;grid-row:auto;flex-direction:row;align-items:center}
.t4d-grid>*:nth-child(5n+1):last-child .t4d-shot{flex:0 0 50%;aspect-ratio:4/3}
.t4d-grid>*:nth-child(5n+1):last-child .t4d-tag{padding:2rem 4rem}
.t4d-grid>*:nth-child(5n+1):last-child .t4d-tag h3{font-size:3.25rem}
.t4d-heading{padding:6rem 2.5rem 2.5rem}
.t4d-tag{padding:1rem 1.25rem 2.25rem}
}

.t4d-foot{background:var(--bk-secondary);color:var(--bk-words-on-secondary);padding-top:4rem;overflow:hidden}
.t4d-foot-in{display:grid;gap:2rem;padding-inline:1.25rem}
.t4d-foot-in>p{font-family:var(--bk-font-display);font-weight:700;--t4-foot:2.1rem;line-height:1.3;max-width:22rem;text-wrap:balance}
.t4d-foot-cols{columns:2;column-gap:1rem}
.t4d-foot-cols>*{break-inside:avoid;padding-bottom:1.5rem}
.t4d-foot h3{font-size:.875rem;font-weight:700}
.t4d-foot a{display:inline-flex;align-items:center;min-height:2.75rem}
.t4d-foot a:hover{text-decoration:underline;text-underline-offset:.4em}
.t4d-foot-contact{display:grid;align-content:start}
.t4d-house{display:block;width:100%;height:auto;margin-top:.75rem}
.t4d-house [data-lit]{fill:var(--bk-accent);transition:opacity .6s}
.t4d-rights{padding:1.1rem 1.25rem calc(1.1rem + env(safe-area-inset-bottom,0px));font-size:.8125rem;opacity:1}
${KNOWS_FROM}{.t4d-rights{background:color-mix(in srgb,var(--bk-secondary) 78%,${awayFrom("var(--bk-words-on-secondary)")})}}
@media (min-width:900px){.t4d-foot{padding-top:6rem}.t4d-foot-in{grid-template-columns:1.1fr 1.9fr;padding-inline:2.5rem}.t4d-foot-in>p{--t4-foot:3rem}.t4d-foot-cols{display:grid;gap:0 1rem;grid-template-columns:repeat(4,1fr)}.t4d-rights{padding-inline:2.5rem}}

@media (prefers-reduced-motion:reduce){.t4d-shot img,.t4d-head,.t4d-cart b{transition:none}}
`;
