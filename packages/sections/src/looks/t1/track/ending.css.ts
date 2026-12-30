// The end of every page: the shop's name painted on the ground, the way names
// lie beside a goal, and the ball that rolls in and rests as its full stop.
// The ground is the wall's own colour under the whole page (`SHARED` in
// skin.tsx); the platform's line below stands on it too.
//
// The name lies on the ground and the ball stands on it, so both live in one
// 3D space: the name leans back by `--tilt`, the ball forward by as much. The
// ball rolls along the foot of the last letter, `--from` its own side. What
// leans back stands lower than its box, so the first line gives half its own
// height back to the page.

import { flat, SHADE, shade, TILE } from "./pitch";
import { lead } from "../title-face";

const NAME = ".t1-foot-word";
const BALL = `${NAME} .t1k-rolls`;
const TWO = `${NAME}:has(>.fit+.fit)`;
const RTL = `.t1-foot[class*="direction:rtl"]`;
const LIVE = "[data-store-root]:not([data-bk-motion=reduce])";

export const ENDING = `
.t1-foot{${SHADE};--foot:transparent;--on-foot:var(--bk-ink);--foot-go:var(--bk-primary);--on-foot-go:var(--bk-on-primary);--tilt:46deg;--from:60vw;--ball:.44em}
${RTL}{--from:-60vw}
.t1-foot-id{view-timeline:--t1k-name}
${NAME}{--fit-max:52vw;transform:perspective(max(44rem,46vw)) rotateX(var(--tilt));transform-origin:50% 100%;font-weight:900;line-height:${lead(1.05)}}
${TWO}{--fit-max:34vw}
${NAME},${NAME} *{transform-style:preserve-3d}
${NAME}.t1-foot-word>.fit:nth-child(n)>span>span{padding-block:.25em .45em;margin-block:-.25em -.45em;background:${TILE} 30% 60%/150rem,${flat("var(--bk-chalk)")};background-blend-mode:hard-light;-webkit-background-clip:text;background-clip:text;color:transparent}
${NAME}.t1-foot-word>.fit:first-child>span>span{margin-top:-.55em}
${NAME}[lang=ar]>.fit:last-child>span>span{margin-bottom:-.28em}
${NAME}>.fit:last-child::after{padding-inline-end:.72em}
${BALL}{display:inline-block;margin:0;margin-inline-start:.14em}
${BALL}::before{animation:none;translate:36% 42%;background:${shade(46)};filter:blur(2px)}
${BALL}::after{animation:none;translate:0 18%;transform:rotateX(calc(var(--tilt)*-1));transform-origin:50% 100%}
@supports (animation-timeline:view()){
@media (prefers-reduced-motion:no-preference){
${LIVE} ${BALL}{animation:t1k-rolls-in linear both;animation-timeline:--t1k-name;animation-range:entry}
${LIVE} ${BALL}::after{animation:t1k-ball-turns steps(11) 2 both;animation-timeline:--t1k-name;animation-range:entry}
${LIVE} .t1-foot:not([class*="direction:rtl"]) .t1k-rolls::after{animation-direction:reverse}
}
}
@keyframes t1k-rolls-in{from{translate:var(--from)}}
.t1-foot-reach{padding-block:1.25rem 2rem}
@media (min-width:1024px){
.t1-foot-main{grid-template-columns:minmax(0,5fr) minmax(0,9fr);gap:2.25rem clamp(3rem,6vw,8rem);padding-block:0 3rem}
.t1-foot-id{display:contents}
${NAME}{--fit-max:min(34vw,54svh);grid-column:1/-1;view-timeline:--t1k-name}
.t1-foot-main{timeline-scope:--t1k-name}
${TWO}{--fit-max:min(20vw,30svh)}
.t1-foot-reach{padding:0}
.t1-foot-cols{align-content:start}
}
[data-store-root] [data-powered-by-fermi]{border:0;background:none}
`;
