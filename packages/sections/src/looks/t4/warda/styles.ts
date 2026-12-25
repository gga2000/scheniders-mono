import { LONE_CHILD } from "../shell/base.styles";
import { titleSize } from "../shell/title-size";

// «وردة»: a flower shop drenched in one colour at a time. A satin ribbon
// ties the pages together and every gift carries its price on a tag.

/** One piece of satin: the shop's main colour with a stitched edge. */
export const SATIN =
  "linear-gradient(var(--bk-primary) 0 .3rem,color-mix(in srgb,var(--bk-on-primary) 45%,var(--bk-primary)) .3rem calc(.3rem + 1px),var(--bk-primary) calc(.3rem + 1px) calc(100% - .3rem - 1px),color-mix(in srgb,var(--bk-on-primary) 45%,var(--bk-primary)) calc(100% - .3rem - 1px) calc(100% - .3rem),var(--bk-primary) calc(100% - .3rem))";

/** The grounds a bouquet can stand on, each with the ink that reads on it. */
export const MOODS_CSS = `
:is(.t4bs,.t4w-head)[data-mood=light]{--g:var(--bk-surface);--i:var(--bk-ink)}
:is(.t4bs,.t4w-head)[data-mood=accent]{--g:var(--bk-accent);--i:var(--bk-on-accent)}
:is(.t4bs,.t4w-head)[data-mood=dark]{--g:var(--bk-secondary);--i:var(--bk-on-secondary)}
`;

export const WARDA_CSS = `${MOODS_CSS}
[data-store-root]{--t4-face:.92}
[data-store-root] [data-latin]{--t4-face:1.1}
.t4w-head{position:relative;z-index:50;background:var(--g,var(--bk-surface));color:var(--i,var(--bk-ink));transition:background-color .7s ease,color .5s ease}
.t4w-bar{display:grid;grid-template-columns:1fr auto 1fr;column-gap:.6rem;align-items:center;height:4rem;padding-inline:1rem;padding-top:env(safe-area-inset-top,0px);box-sizing:content-box}
.t4w-mark{--t4-bar:11.6rem;font-family:var(--bk-font-display);font-weight:700;font-size:1.75rem;line-height:1.5;display:flex;align-items:center;min-height:2.75rem;text-align:center}
.t4w-mark img{height:2.5rem;width:auto;max-width:9rem;object-fit:contain}
.t4w-start{display:flex;align-items:center;gap:1.75rem}
.t4w-toggle,.t4w-cart{display:inline-flex;align-items:center;min-height:2.75rem;font-weight:600;font-size:1.0625rem}
.t4w-cart{justify-self:end;gap:.45rem}
.t4w-cart b{display:grid;place-items:center;min-width:1.65rem;height:1.65rem;padding-inline:.35rem;border-radius:99px;background:var(--bk-primary);color:var(--bk-on-primary);font-size:.875rem;font-weight:700;font-variant-numeric:tabular-nums;line-height:1;transition:transform .35s cubic-bezier(.2,.8,.2,1)}
.t4w-cart[data-bump] b{transform:scale(1.35)}
.t4w-links{display:none}
@media (min-width:900px){.t4w-bar{height:5rem;padding-inline:2.5rem}.t4w-mark{--t4-bar:44rem;font-size:2.35rem}.t4w-links{display:flex;gap:1.75rem;font-weight:500}.t4w-links a{display:inline-flex;align-items:center;min-height:2.75rem;white-space:nowrap}.t4w-links a:hover{text-decoration:underline;text-underline-offset:.4em}}
.t4w-menu{--t4-menu-on:var(--bk-on-primary);--t4-menu-on-ink:var(--bk-primary);background:var(--bk-primary);color:var(--bk-on-primary)}
.t4w-menu .t4-menu-cats a{font-size:clamp(2.3rem,11vw,4rem);line-height:1.5}

.t4w-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.75rem .75rem;padding-bottom:3rem}
.t4w-grid>*:nth-child(even){transform:translateY(3rem)}
.t4w-card{position:relative;color:var(--bk-ink)}
.t4w-shot{position:relative;aspect-ratio:2/3;overflow:hidden;background:var(--bk-surface-alt)}
.t4w-shot:has([data-name-letter]){background:var(--bk-accent)}
.t4w-shot [data-name-letter]{top:24%}
.t4w-shot img{transition:transform 1.2s cubic-bezier(.2,.7,.2,1)}
.t4w-card:hover .t4w-shot img{transform:scale(1.04)}
.t4w-tag{position:absolute;z-index:1;top:0;inset-inline-end:1.35rem;padding-top:1.5rem;transform-origin:50% 0;transform:rotate(5deg);transition:transform .9s cubic-bezier(.3,1.7,.5,1);pointer-events:none}
.t4w-card:nth-child(3n) .t4w-tag,.t4w-grid>*:nth-child(even) .t4w-tag{transform:rotate(-4deg)}
.t4w-card:hover .t4w-tag{transform:rotate(-9deg)}
.t4w-tag::before{content:"";position:absolute;top:0;left:calc(50% - .5px);width:1px;height:2.05rem;background:var(--bk-surface-alt);z-index:1}
.t4w-tag [data-t4-price]{position:relative;display:grid;justify-items:center;gap:.1rem;background:var(--bk-surface-alt);color:var(--bk-primary);font-weight:700;font-size:1.05rem;line-height:1.25;padding:1.15rem .7rem .55rem;clip-path:polygon(28% 0,72% 0,100% .8rem,100% 100%,0 100%,0 .8rem);white-space:nowrap}
.t4w-tag [data-t4-price]::before{content:"";position:absolute;top:.4rem;left:calc(50% - .2rem);width:.4rem;height:.4rem;border-radius:50%;background:var(--bk-primary)}
.t4w-tag small{display:block;text-align:center;font-size:.68em;font-weight:500}
.t4w-tag s{font-size:.75em;font-weight:500;opacity:.8}
.t4w-name{margin-top:.7rem;font-family:var(--bk-font-display);font-weight:700;font-size:1.25rem;line-height:1.55;text-wrap:balance}
.t4w-name a::after{content:"";position:absolute;inset:0}
.t4w-act{position:absolute;z-index:2;inset-inline-start:.6rem;bottom:.6rem}
.t4w-act [data-catalog-add]{width:2.75rem;height:2.75rem}
.t4w-act>a{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:1.1rem;border-radius:99px;background:var(--bk-primary);color:var(--bk-on-primary);font-weight:600}
.t4w-act-out{display:inline-flex;align-items:center;min-height:2.25rem;padding-inline:.9rem;border-radius:99px;background:var(--bk-surface-alt);font-weight:600}
.t4w-gone .t4w-shot img{filter:saturate(.3) opacity(.6)}
.t4w-heading{padding:3.5rem 0 1.75rem}
.t4w-heading :is(h1,h2){font-family:var(--bk-font-display);font-weight:700;font-size:${titleSize("clamp(2.9rem,13.5vw,6.5rem)", "91vw")};line-height:1.3;text-wrap:balance}
.t4w-heading p{margin-top:.35rem;font-size:1.0625rem;line-height:1.8;max-width:32rem}
@media (min-width:900px){.t4w-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:3rem 1.5rem;padding-bottom:4.5rem}.t4w-grid>*:nth-child(even){transform:translateY(4.5rem)}.t4w-heading{padding:5rem 0 2.5rem}.t4w-name{font-size:1.5rem}.t4w-tag{padding-top:2.4rem}.t4w-tag::before{height:2.95rem}.t4w-tag [data-t4-price]{font-size:1.25rem;padding:1.3rem .95rem .7rem}}
.t4w-grid${LONE_CHILD}{grid-template-columns:minmax(0,26rem)}

.t4w-foot{position:relative;margin-top:4rem;background:var(--bk-secondary);color:var(--bk-on-secondary);padding:5rem 1.25rem calc(2rem + env(safe-area-inset-bottom,0px))}
.t4w-foot-band{position:absolute;inset-inline:0;top:-1.4rem;height:2.8rem;background:${SATIN}}
.t4w-foot-bow{position:absolute;top:-4.6rem;left:50%;translate:-50% 0;width:12rem;height:auto;overflow:visible}
.t4w-foot-in{max-width:72rem;margin-inline:auto;text-align:center}
.t4w-foot .t4-foot-name{font-family:var(--bk-font-display);font-weight:700;--t4-foot:clamp(3.2rem,16vw,8.5rem);line-height:1.4;color:var(--bk-surface);text-wrap:balance}
.t4w-foot-tag{font-size:1.125rem;line-height:1.8}
.t4w-foot-cols{columns:2;column-gap:1.5rem;text-align:var(--t4-side,start);margin-top:2.25rem}
.t4w-foot-cols>*{break-inside:avoid;padding-bottom:1.25rem}
.t4w-foot-cols h3{font-family:var(--bk-font-display);font-weight:700;font-size:1.3rem;line-height:1.7;color:var(--bk-surface)}
.t4w-foot a{display:inline-flex;align-items:center;min-height:2.75rem}
.t4w-foot a:hover{text-decoration:underline;text-underline-offset:.4em}
.t4w-foot-contact{display:grid;align-content:start;justify-items:start}
.t4w-foot-contact p{line-height:1.8}
.t4w-foot-rights{margin-top:1rem;font-size:.875rem}
@media (min-width:900px){.t4w-foot{margin-top:6rem}.t4w-foot-cols{display:grid;grid-template-columns:repeat(auto-fit,12rem);justify-content:center;column-gap:3.5rem}}
@media (prefers-reduced-motion:reduce){.t4w-head,.t4w-tag,.t4w-shot img,.t4w-cart b{transition:none}}
`;
