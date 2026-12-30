// The page's opening: the goal, the ground before it, the ball on its spot, and
// the chosen piece's name, price and button.
//
// The goal's box ends in the middle of the painted line; the frame stands
// around its edges, both canvases and the pieces inside it. Everything on the
// ground is measured from the foot of the wall, `--foot` above the lower edge.
// From the back: wall and ground, net 1, frame 2, pieces 3, their cords 4, the
// title 5, the ball's shadow 5, the ball 6, the piece's words and button 7. The
// title stands before the net: a cord across a letter makes it hard to read.
//
// The chosen piece (`data-front`) hangs before the others: larger, with a
// shadow that lies farther off, and a floodlight stands on the wall behind it.
// That is the one whose price stands on the ground.

import { NARROW, WIDE } from "../windows";
import { BALL, flat, frame, GROUND, NET, rim, SHADE, shade, steel, TILE } from "./pitch";
import { SUN, WALL } from "./paint";
import { HOLDS, places } from "./spots";
import { CUT_AT_TWO, digit, lead, snug } from "../title-face";

/** Where the goal's shadow lies: its wall is `--far` cells behind it. */
const [ACROSS, DOWN] = SUN.map((n) => `var(--cell)*var(--far,${WALL})*${n}`);
export const GOAL_FALLS = { across: `calc(${ACROSS})`, down: `calc(${DOWN})` };

/** Behind a piece in the net, to the lower right, as the sun has it. */
export const FALLS = `.8rem 1.05rem .1rem ${shade(34)}`;
/** Behind the one that hangs before the others. */
const FALLS_FAR = `1.15rem 1.55rem .3rem ${shade(30)}`;

export const GOAL = `
.t1k-open{--top:3.5rem;--lay:1rem;--bar:calc(var(--lay) + .5rem);--tube:.8rem;--px:0rem;--cell:2.75rem;--ball:clamp(4.75rem,min(24vw,13.5svh),6.75rem);--lies:calc(var(--ball)*.53);--foot:calc(7.45rem + var(--ball)*.93);--tall:max(calc(100svh - var(--t1-promo,0px) - var(--top)),30rem);--goal:calc(var(--tall) - var(--bar) - var(--foot));${SHADE};position:relative;isolation:isolate;height:var(--tall);overflow:clip;color:var(--bk-ink)}
.t1k-open::before,.t1k-open::after{content:"";position:absolute;z-index:-1;inset:0 0 var(--foot)}
.t1k-open::before{background:${TILE} 50% 50%/cover var(--bk-surface);background-blend-mode:hard-light}
[data-bk-scheme=dark] .t1k-open::before{background:radial-gradient(80% 125% at 28% 0,color-mix(in srgb,var(--bk-ink) 30%,transparent),transparent),${TILE} 50% 50%/cover var(--bk-surface);background-blend-mode:normal,hard-light}
.t1k-open::after{inset:calc(100% - var(--foot)) 0 0;--spot:radial-gradient(closest-side,var(--bk-chalk) 95%,transparent) 50% calc(var(--lies) + var(--ball)*.27)/calc(var(--ball)*.94) calc(var(--ball)*.19) no-repeat;${GROUND};-webkit-mask:linear-gradient(#000 60%,transparent);mask:linear-gradient(#000 60%,transparent)}
.t1k-goal{position:absolute;top:calc(var(--bar) + var(--tube)/2);bottom:calc(var(--foot) - 1.15rem);inset-inline:calc(var(--px) + var(--tube)/2)}
.t1k-words{position:absolute;z-index:5;font-weight:900;line-height:${lead(0.98)};translate:0 -50%;pointer-events:none}
.t1k-shout{position:absolute;z-index:5;top:47%;inset-inline:.5rem;font-weight:900;line-height:1;translate:0 -50%;visibility:hidden}
[data-scored]>.t1k-goal>.t1k-shout{visibility:visible}
[data-scored]>.t1k-goal>.t1k-words{opacity:0;scale:.94}
[data-bk-scheme=dark] :is(.t1k-words,.t1k-shout){color:var(--bk-primary-display)}
.t1k-net{position:absolute;z-index:1;inset:0;overflow:clip;font-size:var(--cell)}
:is(.t1k-net,.t1k-cords){--cord:color-mix(in oklab,var(--bk-chalk) 55%,#fff)}
[data-bk-scheme=dark] :is(.t1k-net,.t1k-cords){--cord:color-mix(in oklab,var(--bk-chalk) 55%,var(--bk-surface))}
.t1k-net::before,.t1k-net::after{content:"";position:absolute;inset:0;background:var(--cord);${NET}}
.t1k-net::before{translate:${GOAL_FALLS.across} ${GOAL_FALLS.down};background:var(--shade);opacity:.27}
[data-live]>.t1k-goal>.t1k-net{opacity:0}
.t1k-cords{position:absolute;z-index:1;inset:0;width:100%;height:100%;font-size:var(--cell);color:var(--cord);outline:0 solid var(--shade);pointer-events:none}
.t1k-cords[data-goal=ties]{z-index:4}
.t1k-frame{position:absolute;z-index:2;inset:calc(var(--tube)/-2) calc(var(--tube)/-2) 0;pointer-events:none}
.t1k-frame::before{content:"";position:absolute;inset:0;background:${frame(steel)}}
.t1k-goal::before{content:"";position:absolute;inset:calc(var(--tube)/-2) calc(var(--tube)/-2) calc(${DOWN} + 1.15rem);translate:${GOAL_FALLS.across} ${GOAL_FALLS.down};background:${frame(() => flat("var(--shade)"))};opacity:.26;pointer-events:none}
.t1k-goal>ul{position:absolute;z-index:3;inset:0}
.t1k-good{position:absolute;container-type:size}
${Object.entries(HOLDS)
  .flatMap(([piece, { own }]) => (own ? [`.t1k-good[data-hold=${piece}]{--own:${own}}`] : []))
  .join("")}
.t1k-lights{position:absolute;inset:0 0 1.15rem;overflow:clip}
.t1k-light{position:absolute}
.t1k-light::before,.t1k-light::after{content:"";position:absolute;top:50%;left:50%;width:min(150%,calc(var(--goal)*var(--of-high)*1.32));aspect-ratio:1;translate:-50% -50%;background:radial-gradient(closest-side,var(--beam) 98.6%,transparent);opacity:0;scale:.8}
.t1k-light::before{--beam:#5e574a;mix-blend-mode:color-dodge}
.t1k-light::after{--beam:color-mix(in oklab,var(--bk-chalk) 16%,#fff);mix-blend-mode:multiply}
[data-bk-scheme=dark] .t1k-light::before{--beam:color-mix(in srgb,var(--bk-ink) 24%,transparent);mix-blend-mode:normal}
[data-bk-scheme=dark] .t1k-light::after{content:none}
.t1k-light[data-on]::before,.t1k-light[data-on]::after{opacity:1;scale:1}
.t1k-hung{position:absolute;inset:0;margin:auto;width:calc(86%*var(--own,1));height:calc(86%*var(--own,1));-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
.t1k-hung:focus-visible{outline:3px solid var(--bk-ink);outline-offset:4px}
.t1k-open:not([data-live]) .t1k-good:first-child>.t1k-hung{scale:1.3}
.t1k-hung img{object-fit:contain;filter:drop-shadow(${FALLS})}
.t1k-board{width:min(86cqw,86cqh);height:min(86cqw,86cqh);${rim(".42rem")};box-shadow:0 0 0 1px ${shade(12)},${FALLS}}
.t1k-board img{object-fit:cover;filter:none}
:is([data-front],.t1k-open:not([data-live]) .t1k-good:first-child>.t1k-hung) img{filter:drop-shadow(${FALLS_FAR})}
.t1k-board:is([data-front],.t1k-open:not([data-live]) .t1k-good:first-child>*){box-shadow:0 0 0 1px ${shade(12)},${FALLS_FAR}}
.t1k-board:is([data-front],.t1k-good:first-child>*) img{filter:none}
.t1k-named{position:absolute;inset:0;display:grid;align-content:center;padding:10%;color:#1d1816;font-weight:900;line-height:${lead(1.1)};text-align:center}
.t1k-ball-shadow{position:absolute;z-index:5;top:calc(100% - var(--foot) + var(--lies) + var(--ball)*.31);left:calc(50% + var(--ball)*.18);width:calc(var(--ball)*1.1);height:calc(var(--ball)*.286);translate:-50% -50%;border-radius:50%;background:var(--shade);opacity:.42;filter:blur(3px);pointer-events:none}
.t1k-ball{position:absolute;z-index:6;top:calc(100% - var(--foot) + var(--lies) - var(--ball)*.62);left:calc(50% - var(--ball)/2);width:var(--ball);height:var(--ball);border-radius:50%;cursor:grab;touch-action:none;will-change:transform;-webkit-tap-highlight-color:transparent}
.t1k-ball:active{cursor:grabbing}
.t1k-ball:focus-visible{outline:3px solid var(--bk-ink);outline-offset:4px}
.t1k-ball>i{position:absolute;inset:0;${BALL}}
.t1k-buy{position:absolute;z-index:7}
.t1k-name{display:block;unicode-bidi:isolate;font-weight:900;line-height:${lead(1.15)}}
.t1k-name[data-long]{${CUT_AT_TWO}}
.t1k-who{position:relative}
.t1k-name::after{content:"";position:absolute;inset-block:0;inset-inline:0 50%}
.t1k-name:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.25em}
.t1k-name:focus-visible{outline:3px solid var(--bk-ink);outline-offset:2px}
.t1k-price{flex:none;font-weight:900;line-height:1.2}
.t1k-price small{font:700 .55em/1 var(--bk-font-body),sans-serif}
.t1k-go{display:flex;align-items:center;justify-content:center;gap:.5rem;width:100%;min-height:4.25rem;padding-inline:1rem;background:var(--bk-primary);color:var(--bk-on-primary);font:900 ${snug("1.5rem", "1.125rem")}/1.2 var(--bk-font-display),sans-serif;text-align:center;transition:background-color .15s}
.t1k-go:hover{background:color-mix(in srgb,var(--bk-primary) 88%,var(--bk-on-primary))}
.t1k-go:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
@media (prefers-reduced-motion:no-preference){.t1k-words{transition:opacity .14s,scale .22s cubic-bezier(.2,.7,.2,1)}.t1k-light::before,.t1k-light::after{transition:opacity .12s,scale .32s cubic-bezier(.2,.9,.3,1)}}
@media (hover:hover){.t1k-hung img{transition:scale .25s cubic-bezier(.2,.7,.2,1)}.t1k-hung:hover img{scale:1.04}}
@media (prefers-reduced-motion:no-preference){
.t1k-who>*{animation:t1k-in .3s cubic-bezier(.2,.7,.2,1)}
}
@keyframes t1k-in{from{opacity:0;transform:translateY(.375rem)}}
@media ${NARROW}{
.t1k-title{--fit-max:calc(var(--goal)*.27/var(--long));top:50.5%;inset-inline:1rem;text-align:center}
.t1k-shout{--fit-max:min(44vw,calc(var(--goal)*.36));text-align:center}
[data-goal-shot="1"] :is(.t1k-title,.t1k-shout){top:17%}
[data-goal-shot="1"] .t1k-shout{--fit-max:calc(var(--goal)*.32)}
.t1k-words>.t1k-words-short{display:none}
.t1k-shout>.fit{justify-content:center}
.t1k-buy{inset:auto 0 0}
.t1k-who{display:flex;align-items:center;justify-content:space-between;gap:1rem;height:2.95rem;padding-inline:1rem}
.t1k-name{font-size:clamp(1.125rem,(100vw - 10.5rem)/(var(--letters)*.56*var(--bk-display-wide,1)),1.7rem)}
.t1k-name[data-long]{max-width:calc(50% - 2rem)}
.t1k-price{font-size:min(1.55rem,48vw/(var(--chars)*${digit(0.5)}))}
${places("phone")}
}
@media (min-width:600px) and (max-aspect-ratio:999/1000) and (max-width:1023.98px){.t1k-open{--ball:8rem}}
@media ${WIDE}{
.t1k-open{--lay:1.25rem;--tube:1.05rem;--px:4vw;--cell:max(3.5rem,3.9vw);--foot:clamp(12.5rem,21svh,17rem);--ball:clamp(9rem,17svh,13rem);--lies:4.8rem;--tall:max(min(calc(100svh - var(--t1-promo,0px) - var(--top)),72vw),30rem)}
.t1k-title{--fit-max:min(calc(var(--goal)*.6),calc(var(--goal)*.88/var(--short)));top:47%;inset-inline:29.5%;text-align:center}
.t1k-words>.t1k-words-long{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1k-shout{--fit-max:min(27vw,54svh);text-align:center}
[data-goal-shot="1"] :is(.t1k-title,.t1k-shout){inset-inline:45% 3%}
.t1k-buy{bottom:1.5rem;inset-inline-start:var(--px);width:min(21rem,calc(50vw - var(--px) - var(--ball)/2 - 1.5rem))}
.t1k-who{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;margin-bottom:.9rem}
.t1k-name{font-size:clamp(1.25rem,12rem/(var(--letters)*.56*var(--bk-display-wide,1)),1.875rem)}
.t1k-price{font-size:min(1.7rem,11rem/(var(--chars)*${digit(0.5)}))}
${places("wide")}
}
@media (min-width:1024px){.t1k-open{--top:4.5rem}}
`;
