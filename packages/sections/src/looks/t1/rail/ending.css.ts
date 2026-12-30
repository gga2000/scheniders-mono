// The end of every page: the cotton bag an abaya goes home in, on the same
// rail, with the shop's name printed on it. On a phone everything the shop
// says at the end is printed there too; on wider screens the bag carries the
// name and how to reach the shop, and the links stand on the wall beside it.
// The wall goes on under the platform's own line, to the very end.
//
// `--bag` is how wide the bag is. It is as long as what is printed on it: one
// copy of its photo hangs from the hook, another stands on the hem, and the
// first melts into the second where the cloth is plain.

import { ON_PAPER, rod, SHADE, shade } from "./brass";
import { lead } from "../title-face";

/** Where its shoulders end and the plain cloth begins, and how long the two
 *  copies take to change places. In widths of the bag. */
const SHOULDERS = 0.64;
const MELT = 0.24;
/** How far under the hook's top the rail runs through it. */
const HOOK = 0.017;

/** `long` is the photo's height in widths. The lower copy begins under its own
 *  shoulders, however long the bag is. */
const bag = (part: string, file: string, long: number) => {
  const cloth = `max(var(--bag)*${SHOULDERS},100% - var(--bag)*${(long - SHOULDERS).toFixed(4)})`;
  const photo = `content:"";position:absolute;z-index:-1;background:url(/looks/t1/${file}.webp) 0 var(--end)/100% auto no-repeat`;
  const melt = `linear-gradient(#000 ${cloth},transparent calc(${cloth} + var(--bag)*${MELT}))`;
  return `
${part}::before{${photo};--end:100%;inset:${cloth} 0 0}
${part}::after{${photo};--end:0%;inset:0;-webkit-mask-image:${melt};mask-image:${melt}}`;
};
/** What is printed on it. */
const HANGS = `position:relative;isolation:isolate;${ON_PAPER};width:var(--bag);--lean:.4;transform-origin:50% calc(var(--bag)*${HOOK});filter:drop-shadow(calc(var(--bag)*.045) calc(var(--bag)*.05) 2px ${shade(42)})`;
/** It comes in with a small swing and hangs still once its hem is on the screen. */
const settles = (width: string, part: string) =>
  `@media ${width} and (prefers-reduced-motion:no-preference){[data-store-root]:not([data-bk-motion=reduce]) ${part}{animation:t1r-settle linear both;animation-timeline:view();animation-range:entry}}`;
const PHONE = "(max-width:639.98px)";
const WIDER = "(min-width:640px)";

export const ENDING = `
.t1-foot{${SHADE};--foot:transparent;--on-foot:var(--bk-ink);--foot-go:var(--bk-primary);--on-foot-go:var(--bk-on-primary);--print:color-mix(in srgb,var(--bk-secondary-display) 92%,#22270f);--rail:1.25rem;--rod:.5rem;--fall:1rem;background:${rod("var(--rail)")}}
[data-bk-scheme=dark] .t1-foot{--print:#22270f}
.t1-foot-word{color:var(--print);font-weight:900;line-height:${lead(1.2)};mix-blend-mode:multiply}
.t1-foot-reach>a:not(.t1-foot-address){font-size:min(1.5em,calc(var(--bag)*.05))}
@supports (animation-timeline:view()){${settles(PHONE, ".t1-foot-main")}${settles(WIDER, ".t1-foot-id")}}
@media ${PHONE}{
.t1-foot{--bag:min(calc(100vw - 1.25rem),30rem)}
.t1-foot-main{${HANGS};margin:calc(var(--rail) - var(--bag)*${HOOK}) auto 0;padding:calc(var(--bag)*.44) calc(var(--bag)*.1) calc(var(--bag)*.13)}
${bag(".t1-foot-main", "rail-bag", 2.3347)}
.t1-foot-word{--fit-max:calc(var(--bag)*.36)}
.t1-foot-news{padding-top:2.5rem}
.t1-foot-end{padding-top:2.25rem}
}
@media ${WIDER}{
.t1-foot{--bag:clamp(20rem,min(36vw,calc((100svh - 8rem)/1.32)),42rem);--rail:2rem;--rod:.625rem;--fall:1.75rem;display:grid;grid-template:minmax(6.5rem,1fr) repeat(3,auto)/auto minmax(0,1fr);column-gap:clamp(2rem,6vw,7rem);padding:0 clamp(1.5rem,4vw,5rem) 2.5rem}
.t1-foot-main{display:contents}
.t1-foot-id{${HANGS};grid-area:1/1/-1/2;min-height:calc(var(--bag)*1.4);margin-top:calc(var(--rail) - var(--bag)*${HOOK});padding:calc(var(--bag)*.42) calc(var(--bag)*.1) calc(var(--bag)*.13);font-size:clamp(1rem,.95vw,1.5rem)}
${bag(".t1-foot-id", "rail-bag-short", 1.6845)}
.t1-foot-word{--fit-max:calc(var(--bag)*.36)}
.t1-foot-reach{padding-block:.75rem 0}
.t1-foot-cols{grid-area:2/2;font-size:clamp(1rem,1.2vw,1.75rem)}
.t1-foot-news{grid-area:3/2;padding:2.5rem 0 0}
.t1-foot-end{grid-area:4/2;padding:2.5rem 0 0}
}
[data-store-root] [data-powered-by-fermi]{border:0;background:none}
`;
