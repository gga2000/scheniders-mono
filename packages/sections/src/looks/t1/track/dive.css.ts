// The goalkeeper's dive (`keeper_dive`). He is cut out of his photo and flies
// across the wall as the page is scrolled; the ball comes the other way, and
// they meet when the part is in the middle of the screen. Where nothing may
// move he hangs there with the ball between his hands, which is also what a
// browser without scroll timelines draws.
//
// The ball lives in his box, so after the catch it cannot leave his hands.
// `--w` is how wide his photo is; it is `KEEPER` times as wide as high. A
// shop's own photo is a large board standing on the ground instead.

import { NARROW, WIDE } from "../windows";
import { GROUND, SHADE, shade, TILE } from "./pitch";

/** His photo: its width in heights. */
const KEEPER = 2.2045;
/** His shadow's picture has air around it, a share of his width. */
const AIR = 0.05;

const SHAPE = "url(/looks/t1/keeper-shade.webp) 0 0/100% 100% no-repeat";
const FALLS = `.8rem 1.05rem .1rem ${shade(34)}`;

export const DIVE = `
.t1k-dive{${SHADE};--ball:calc(var(--w)*.116);position:relative;isolation:isolate;display:grid;overflow:clip;view-timeline:--t1k-dive;background:${TILE} 0 0/150rem var(--bk-surface);background-blend-mode:hard-light;color:var(--bk-ink)}
[data-bk-scheme=dark] .t1k-dive::before{content:"";position:absolute;z-index:-2;inset:0;background:radial-gradient(70% 90% at 34% 34%,color-mix(in srgb,var(--bk-ink) 38%,transparent),transparent);-webkit-mask:linear-gradient(transparent,#000 7rem calc(100% - 14rem),transparent);mask:linear-gradient(transparent,#000 7rem calc(100% - 14rem),transparent)}
.t1k-dive::after{content:"";position:absolute;z-index:-1;inset:0;${GROUND};-webkit-mask:linear-gradient(#000 60%,transparent);mask:linear-gradient(#000 60%,transparent)}
.t1k-dive-title{font-weight:900;line-height:max(.98,var(--bk-display-leading,0))}
[data-bk-scheme=dark] .t1k-dive-title{color:var(--bk-primary-display)}
.t1k-dive-say{max-width:30rem;font-size:1.1875rem;font-weight:600;line-height:1.6;text-wrap:pretty}
.t1k-keeper{position:relative;z-index:1;justify-self:left;width:var(--w);height:calc(var(--w)/${KEEPER});pointer-events:none}
.t1k-keeper>*{position:absolute}
.t1k-keeper-shade{inset:calc(var(--w)*-${AIR});translate:calc(var(--w)*.045) calc(var(--w)*.062);background:${shade(36)};-webkit-mask:${SHAPE};mask:${SHAPE}}
.t1k-keeper-ball{left:calc(var(--w)*.084 - var(--ball)/2);top:calc(var(--w)*.051 - var(--ball)/2);width:var(--ball);height:var(--ball)}
.t1k-keeper-ball::before,.t1k-keeper-ball::after{content:"";position:absolute;inset:0;border-radius:50%}
.t1k-keeper-ball::before{translate:40% 55%;background:${shade(34)};filter:blur(2px)}
.t1k-keeper-ball::after{background:url(/looks/t1/goal-ball.webp) 0 0/1200% 100%}
.t1k-stands{--ball:clamp(4.5rem,18vw,8.5rem);position:relative;z-index:1}
.t1k-stands-board{position:relative;display:block;border:.6rem solid #fdfbf7;background:#fdfbf7;box-shadow:0 0 0 1px ${shade(12)},1.1rem .9rem .1rem ${shade(32)}}
.t1k-stands-board img{object-fit:cover}
.t1k-stands .t1k-rolls{position:absolute;bottom:-1.1rem;margin:0}
@supports (animation-timeline:view()){
@media (prefers-reduced-motion:no-preference){
[data-store-root]:not([data-bk-motion=reduce]) .t1k-keeper{animation:t1k-dives linear both;animation-timeline:--t1k-dive}
[data-store-root]:not([data-bk-motion=reduce]) .t1k-keeper-ball{animation:t1k-shot linear both;animation-timeline:--t1k-dive}
[data-store-root]:not([data-bk-motion=reduce]) .t1k-keeper-ball::after{animation:t1k-ball-turns steps(11) both;animation-timeline:--t1k-dive;animation-range:cover 4% cover 46%}
}
}
@keyframes t1k-dives{0%{transform:translate(calc(var(--reach)*1),calc(var(--w)*.05)) rotate(5deg);animation-timing-function:cubic-bezier(.3,.2,.6,1)}46%{transform:none;animation-timing-function:cubic-bezier(.4,0,.8,.7)}100%{transform:translate(calc(var(--reach)*-.34),calc(var(--w)*.05)) rotate(-5deg)}}
@keyframes t1k-shot{0%{transform:translate(calc(var(--reach)*-2.1),calc(var(--w)*-.03))}46%,100%{transform:none}}
@media ${NARROW}{
.t1k-dive{--w:min(186vw,62rem);--reach:50vw;grid-template:auto auto 2.4rem auto auto/minmax(0,1fr);padding-block:2.75rem 2rem}
.t1k-dive::after{grid-area:3/1/-1/2;bottom:-2rem}
.t1k-dive-words{display:contents}
.t1k-dive-words>*,.t1k-dive>:not(.t1k-dive-words){grid-column:1}
.t1k-dive-title{--fit-max:min(10rem,30vw);grid-row:1;padding-inline:1rem}
.t1k-dive-title>.t1k-dive-wide{display:none}
.t1k-keeper{grid-row:2;margin:calc(var(--w)*.025) 0 calc(var(--w)*.045) 3vw}
.t1k-stands{grid-row:2;width:min(76vw,30rem);margin:1.75rem 0 -.75rem 1rem;justify-self:left}
.t1k-stands-board{aspect-ratio:4/5}
.t1k-stands .t1k-rolls{left:calc(100% - var(--ball)*.35)}
.t1k-dive-say{grid-row:4;padding:.5rem 1rem 0}
.t1k-dive .t1k-go{grid-row:5;width:auto;margin:1rem 1rem 0}
}
@media ${WIDE}{
.t1k-dive{--tall:clamp(33rem,calc(100svh - 4.5rem),66rem);--foot:clamp(7.5rem,calc(var(--tall)*.2),11rem);--w:min(75vw,calc((var(--tall)*.84 - 3rem)*${KEEPER}*.9));--left:max(4vw,calc((100vw - var(--w))*.42));--reach:34vw;grid-template:minmax(0,1fr)/minmax(0,1fr);min-height:var(--tall)}
.t1k-dive[data-long]{--left:max(4vw,calc((100vw - var(--w))*.9 - 1rem))}
.t1k-dive::after{top:calc(100% - var(--foot))}
.t1k-keeper{grid-area:1/1;align-self:end;margin:0 0 calc(var(--tall)*.16) var(--left)}
.t1k-dive[data-long] .t1k-keeper{margin-bottom:calc(var(--tall)*.16 + (var(--tall)*.84 - var(--w)/${KEEPER} - 2.5rem)*.4)}
.t1k-stands{--board:calc(var(--tall)*.8 - 3.5rem);grid-area:1/1;align-self:end;justify-self:left;margin:0 0 calc(var(--foot) - 1.9rem) 6vw}
.t1k-stands-board{height:var(--board);width:calc(var(--board)*.8)}
.t1k-stands .t1k-rolls{left:calc(100% + .5rem)}
.t1k-dive:not([data-keeper]) .t1k-dive-words{justify-self:right;width:calc(94% - (var(--tall)*.8 - 3.5rem)*.8 - var(--ball) - 3rem);--ball:clamp(4.5rem,18vw,8.5rem)}
.t1k-dive:not([data-keeper]) .t1k-dive-title{width:100%}
.t1k-dive:not([data-keeper]) :is(.t1k-dive-say,.t1k-go){justify-self:start;width:min(100%,25rem)}
.t1k-dive-words{grid-area:1/1;display:grid;grid-template:auto minmax(0,1fr) auto var(--foot)/minmax(0,1fr);padding:2.5rem 2rem 0}
.t1k-dive-title{--fit-max:min(16rem,calc(var(--tall)*.36/var(--lines)));justify-self:right;width:calc(100% - var(--left) - var(--w)*(.27 + var(--lines)*.1))}
.t1k-dive-title[data-recut]>:first-child{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1k-dive-say,.t1k-dive .t1k-go{position:relative;z-index:2;justify-self:left;width:min(25rem,calc(var(--left) + var(--w)*.4 - 2rem))}
.t1k-dive-say{grid-row:3;padding-bottom:1rem}
.t1k-dive .t1k-go{grid-row:4;align-self:center;margin-top:1.25rem}
}
`;
