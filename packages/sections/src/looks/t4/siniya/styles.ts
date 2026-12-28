import { LONE_CHILD } from "../shell/base.styles";
import { titleLines, titleSize } from "../shell/title-size";

// «صينية»: everything round, everything big. Plum syrup runs down from the
// header over a pistachio cloth, sweets come on plates with the price on a
// paper flag stuck in them.
const tile = (d: string, w: number, h: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}'><path d='${d}'/></svg>`)}")`;

export const DRIP = tile(
  "M0 0H420V20C404 20 402 34 400 52C398 74 374 74 372 52C370 34 366 26 350 26C334 26 331 44 330 70C329 98 299 98 298 70C297 40 292 24 274 24C256 24 254 32 252 42C250 56 232 56 230 42C228 30 222 22 206 22C188 22 185 46 184 82C183 116 149 116 148 82C147 44 142 24 124 24C108 24 106 36 104 50C102 64 82 64 80 50C78 34 72 22 54 22C40 22 38 30 36 38C34 48 20 48 18 38C16 28 12 20 0 20Z",
  420,
  120,
);
export const SCALLOP = tile("M0 0H40A20 20 0 0 1 0 0Z", 40, 20);
/** A card with scallops all round, whatever its height: a field of dots as
 *  wide as `--bump` that ends at its edges, and a plain middle over the gaps
 *  between them. */
export const SCALLOP_CARD =
  "radial-gradient(closest-side,#000 97%,transparent) 0 0/var(--bump) var(--bump) round,linear-gradient(#000 0 0) 50%/calc(100% - var(--bump)*.96) calc(100% - var(--bump)*.96) no-repeat";

export const SINIYA_CSS = `
[data-store-root]{--t4-face:1}
.t4s-head{position:relative;z-index:50;background:var(--bk-primary);color:var(--bk-surface-alt-on-primary)}
.t4s-head::after{content:"";position:absolute;inset-inline:0;top:calc(100% - 1px);height:3.4rem;background:var(--bk-primary);-webkit-mask:${DRIP} 0 0/12rem auto repeat-x;mask:${DRIP} 0 0/12rem auto repeat-x;pointer-events:none}
.t4s-bar{display:grid;grid-template-columns:1fr auto 1fr;column-gap:.5rem;align-items:center;height:3.75rem;padding-inline:1rem;padding-top:env(safe-area-inset-top,0px);box-sizing:content-box}
.t4s-mark{--t4-bar:9.2rem;text-align:center;font-family:var(--bk-font-display);font-weight:800;font-size:1.5rem;line-height:1.3;color:var(--bk-secondary-on-primary);display:flex;align-items:center;min-height:2.75rem}
.t4s-mark img{height:2.5rem;width:auto;max-width:9rem;object-fit:contain}
.t4s-toggle{justify-self:start;width:2.75rem;height:2.75rem;display:grid;place-content:center;grid-template-columns:repeat(2,.55rem);gap:.32rem}
.t4s-toggle i{width:.55rem;height:.55rem;border-radius:50%;background:currentColor}
.t4s-cart{justify-self:end;display:grid;place-items:center;width:2.75rem;height:2.75rem;border-radius:50%;background:var(--bk-secondary);color:var(--bk-primary-on-secondary);font-family:var(--bk-font-display);font-weight:800;font-size:1.05rem;line-height:1;box-shadow:inset 0 0 0 .22rem var(--bk-primary),0 0 0 2px var(--bk-secondary);font-variant-numeric:tabular-nums;transition:transform .35s cubic-bezier(.2,.8,.2,1)}
.t4s-cart[data-bump]{transform:scale(1.18) rotate(-14deg)}
.t4s-links{display:none}
@media (min-width:900px){.t4s-bar{height:4.75rem;padding-inline:2.5rem}.t4s-mark{--t4-bar:44rem;font-size:2rem}.t4s-start{display:flex;align-items:center;gap:1.5rem}.t4s-links{display:flex;gap:1.5rem;font-weight:600}.t4s-links a{display:inline-flex;align-items:center;min-height:2.75rem;white-space:nowrap}.t4s-links a:hover{color:var(--bk-secondary-on-primary)}.t4s-head::after{-webkit-mask-size:19rem auto;mask-size:19rem auto;height:5.4rem}}
.t4s-menu{--t4-menu-on:var(--bk-surface-alt-on-primary);--t4-menu-on-ink:var(--bk-primary);background:var(--bk-primary);color:var(--bk-surface-alt-on-primary)}
.t4s-menu .t4-menu-name{color:var(--bk-secondary-on-primary)}
.t4s-menu .t4-menu-cats a{font-weight:800}
.t4s-menu .t4-menu-photo{width:4rem;height:4rem}

.t4s-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.9rem .9rem;padding-bottom:2.75rem}
.t4s-grid>*:nth-child(even){transform:translateY(2.75rem)}
.t4s-card{display:flex;flex-direction:column;align-items:center;text-align:center;color:var(--bk-ink)}
.t4s-plate{position:relative;width:100%;aspect-ratio:1}
.t4s-disc{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:var(--bk-surface-alt);box-shadow:0 1.1rem 1.6rem -.9rem color-mix(in srgb,var(--bk-dark) 55%,transparent);transition:transform .9s cubic-bezier(.2,.8,.2,1)}
.t4s-disc img{scale:1.045}
.t4s-disc [data-clip-badge]{top:auto;bottom:24%;margin-inline:9%}
.t4s-card:hover .t4s-disc{transform:rotate(16deg)}
.t4s-mast{position:absolute;top:-.55rem;inset-inline:0 -.75rem;display:grid;grid-template-columns:minmax(0,calc(42% - .3rem)) auto 1fr;pointer-events:none}
.t4s-flag{position:relative;grid-column:2;height:4.1rem;padding-inline-start:.16rem;transform-origin:0 100%;transform:rotate(5deg);transition:transform .5s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(0 .2rem .15rem rgb(0 0 0/.25))}
.t4s-flag::before{content:"";position:absolute;inset-block:0;inset-inline-start:0;width:.16rem;border-radius:.1rem;background:var(--bk-surface-alt)}
.t4s-card:hover .t4s-flag{transform:rotate(-3deg)}
.t4s-flag [data-t4-price]{display:grid;gap:.12rem;justify-items:start;background:var(--bk-accent);color:var(--bk-words-on-accent);font-family:var(--bk-font-display);font-weight:800;font-size:1rem;line-height:1;padding:.5rem .45rem .42rem 1.05rem;clip-path:polygon(0 0,100% 0,100% 100%,0 100%,.6rem 50%);white-space:nowrap}
.t4s:not(.t4s-ltr) .t4s-flag{transform:rotate(-5deg);transform-origin:100% 100%}
.t4s-ltr .t4s-flag [data-t4-price]{padding:.5rem 1.05rem .42rem .45rem;clip-path:polygon(0 0,100% 0,calc(100% - .6rem) 50%,100% 100%,0 100%)}
.t4s-flag small{font-size:.65em;font-weight:600}
.t4s-flag s{font-size:.75em;font-weight:600;opacity:.8}
.t4s-name{margin-top:1.75rem;font-family:var(--bk-font-display);font-weight:700;font-size:1.2rem;line-height:1.35;text-wrap:balance}
.t4s-name a::after{content:"";position:absolute;inset:0}
.t4s-act{position:absolute;z-index:1;bottom:-1.35rem;inset-inline:0;display:flex;justify-content:center;pointer-events:none}
.t4s-act>*{pointer-events:auto}
.t4s-act [data-catalog-add]{width:3rem;height:3rem;box-shadow:0 0 0 .3rem var(--bk-surface)}
.t4s-act>a{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:1.25rem;border-radius:99px;background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700}
.t4s-gone .t4s-disc{filter:saturate(.25) opacity(.6)}
.t4s-act-out{white-space:nowrap;inset-inline:auto;left:50%;translate:-50% 0;align-items:center;min-height:2.5rem;padding-inline:1.1rem;border-radius:99px;background:var(--bk-surface-alt);font-weight:700}
.t4s-heading{padding:3.25rem 0 2.75rem;text-align:center}
.t4s-heading :is(h1,h2){font-family:var(--bk-font-display);font-weight:800;font-size:${titleSize("clamp(3rem,14vw,6.5rem)", "91vw")};line-height:${titleLines(1.08)};text-wrap:balance}
.t4s-heading p{margin-top:.6rem;font-size:1.0625rem;line-height:1.75;max-width:32rem;margin-inline:auto}
@media (min-width:900px){.t4s-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:4rem 2.25rem;padding-bottom:3.5rem}.t4s-grid>*:nth-child(even){transform:translateY(3.5rem)}.t4s-heading{padding:5rem 0 3.5rem}.t4s-name{font-size:1.4rem}.t4s-flag{height:5rem}.t4s-flag [data-t4-price]{font-size:1.2rem}}
.t4s-grid${LONE_CHILD}{grid-template-columns:minmax(0,20rem);justify-content:center}

.t4s-foot{position:relative;margin-top:3.5rem;background:var(--bk-secondary);color:var(--bk-primary-on-secondary);padding:3.5rem 1.25rem calc(2rem + env(safe-area-inset-bottom,0px));text-align:center}
.t4s-foot::before{content:"";position:absolute;inset-inline:0;bottom:calc(100% - 1px);height:1.25rem;background:var(--bk-secondary);transform:scaleY(-1);-webkit-mask:${SCALLOP} 50% 0/2.5rem 1.25rem repeat-x;mask:${SCALLOP} 50% 0/2.5rem 1.25rem repeat-x}
.t4s-foot .t4-foot-name{font-family:var(--bk-font-display);font-weight:800;--t4-foot:clamp(3.4rem,17vw,11rem);line-height:${titleLines(1.05)};text-wrap:balance}
.t4s-foot-tag{font-size:1.15rem;font-weight:600;margin-top:.75rem}
.t4s-foot-links{display:flex;flex-wrap:wrap;justify-content:center;gap:0 1.4rem;max-width:72rem;margin:2rem auto 0}
.t4s-foot a{display:inline-flex;align-items:center;min-height:2.75rem;font-weight:600}
.t4s-foot a:hover{text-decoration:underline;text-underline-offset:.35em}
.t4s-foot-contact{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0 1.75rem;margin-top:.75rem}
.t4s-foot-rights{margin-top:1.75rem;font-size:.875rem}
.t4s-foot .t4-foot-extras{display:grid;justify-items:center;margin-top:1.25rem}
@media (prefers-reduced-motion:reduce){.t4s-disc,.t4s-flag,.t4s-cart{transition:none}}
`;
