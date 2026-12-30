// =====================================================================
// Paper tags: what a shopper picks from hangs on strings
// =====================================================================
// The sizes on a piece's own page, and the shop's departments over the
// catalogue. `--t1-opt` is the paper, `--t1-on` the one that is chosen. A tag
// hangs 1.25rem under what holds it.
// =====================================================================

import { shade } from "./brass";

/** The tags a selector names. `!important` is for a button that brings colours
 *  of its own. */
export const paperTags = (tag: string) => {
  const paper = (colour: string) => `radial-gradient(circle at 50% .625rem,transparent .1875rem,var(${colour}) .21875rem)`;
  return `
${tag}{position:relative;isolation:isolate;background:none!important;filter:drop-shadow(.1875rem .25rem .0625rem ${shade(24)});font-family:var(--bk-font-display);font-weight:900;transform-origin:50% -1.125rem}
${tag}::before{content:"";position:absolute;bottom:calc(100% - .75rem);left:50%;width:.4375rem;height:1.75rem;margin-left:-.21875rem;border:1.5px solid color-mix(in srgb,var(--bk-ink) 72%,var(--bk-surface));border-radius:.25rem}
${tag}::after{content:"";position:absolute;inset:0;z-index:-1;background:${paper("--t1-opt")};clip-path:polygon(.75rem 0,calc(100% - .75rem) 0,100% .75rem,100% 100%,0 100%,0 .75rem);transition:background-color .15s}
${tag}[aria-pressed=true]{color:var(--t1-on-text)!important}
${tag}[aria-pressed=true]::after{background:${paper("--t1-on")}}
@media (prefers-reduced-motion:no-preference){${tag}[aria-pressed=true]{animation:t1r-tag .7s cubic-bezier(.3,.6,.4,1)}}
@keyframes t1r-tag{0%{rotate:0deg}22%{rotate:9deg}48%{rotate:-5deg}72%{rotate:2.4deg}100%{rotate:0deg}}
`;
};
