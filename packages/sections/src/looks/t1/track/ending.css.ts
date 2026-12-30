// The end of every page: the shop's name in white paint on the wall, the goal
// line at its foot, and the ball that rolls along the line and rests as the
// name's full stop. The wall is the page's own ground (`SHARED` in skin.tsx);
// the ground before it lightens into that colour under the links.
//
// The ball stands in the name's last line, so it is always beside its last
// letter; `--down` takes it from there to the ground, and `--from` is the side
// it comes from. `--under` is how far the wall goes on under that line: dots
// there, and the deeper tails of another Arabic face on an English page, need
// more of it.

import { flat, GRAIN, GROUND, SHADE, shade, TILE } from "./pitch";
import { lead } from "../title-face";

const NAME = ".t1-foot-word";
const BALL = `${NAME} .t1k-rolls`;
const TWO = `${NAME}:has(>.fit+.fit)`;
const RTL = `.t1-foot[class*="direction:rtl"]`;
const LIVE = "[data-store-root]:not([data-bk-motion=reduce])";

export const ENDING = `
.t1-foot{${SHADE};--foot:transparent;--on-foot:var(--bk-ink);--foot-go:var(--bk-primary);--on-foot-go:var(--bk-on-primary);--from:60vw;--ball:min(.56em,11rem);isolation:isolate}
${RTL}{--from:-60vw}
.t1-foot-id{view-timeline:--t1k-name}
${NAME}{--fit-max:50vw;--under:.08em;position:relative;font-weight:900;line-height:${lead(1.05)}}
${NAME}:is([data-hangs],[lang=ar]){--under:.22em}
${TWO}{--fit-max:34vw}
${NAME}::after{content:"";position:absolute;z-index:-1;inset:100% -50vw auto;height:26rem;--lit:16rem;${GROUND};-webkit-mask:linear-gradient(#000 60%,transparent);mask:linear-gradient(#000 60%,transparent)}
${NAME}.t1-foot-word>.fit:nth-child(n)>span>span{padding-block:.25em .45em;margin-block:-.25em -.45em;background:${TILE} 30% 60%/${GRAIN},${flat("var(--bk-chalk)")};background-blend-mode:hard-light;-webkit-background-clip:text;background-clip:text;color:transparent}
${NAME}.t1-foot-word>.fit:last-child>span>span{margin-bottom:calc(var(--under) - .45em)}
${NAME}>.fit:last-child::after{padding-inline-end:.68em}
${BALL}{--down:calc(var(--under) + 1.1rem + var(--ball)*.34);display:inline-block;vertical-align:bottom;margin:0;margin-inline-start:.12em;translate:0 var(--down)}
${BALL}::before{inset:78.7% auto auto 13%;width:110%;height:28.6%;translate:none;background:${shade(42)};filter:blur(3px)}
@supports (animation-timeline:view()){
@media (prefers-reduced-motion:no-preference){
${LIVE} ${BALL}{animation:t1k-rolls-in linear both;animation-timeline:--t1k-name;animation-range:entry}
${LIVE} ${BALL}::after{animation:t1k-ball-turns steps(11) 2 both;animation-timeline:--t1k-name;animation-range:entry}
${LIVE} .t1-foot:not([class*="direction:rtl"]) .t1k-rolls::after{animation-direction:reverse}
}
}
@keyframes t1k-rolls-in{from{translate:var(--from) var(--down)}}
.t1-foot-reach{padding-block:4.75rem 2rem}
@media (min-width:1024px){
.t1-foot-main{grid-template-columns:minmax(0,5fr) minmax(0,9fr);gap:7rem clamp(3rem,6vw,8rem);padding-block:2rem 3rem}
.t1-foot-id{display:contents}
${NAME}{--fit-max:min(30vw,44svh);grid-column:1/-1;view-timeline:--t1k-name}
.t1-foot-main{timeline-scope:--t1k-name}
${TWO}{--fit-max:min(18vw,26svh)}
.t1-foot-reach{padding:0}
.t1-foot-cols{align-content:start}
}
[data-store-root] [data-powered-by-fermi]{border:0;background:none}
[data-store-root] [data-powered-by-fermi] img{filter:brightness(0)}
[data-store-root][data-bk-scheme=dark] [data-powered-by-fermi] img{filter:brightness(0) invert(1)}
`;
