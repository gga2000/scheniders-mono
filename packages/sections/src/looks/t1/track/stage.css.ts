// =====================================================================
// A piece's own page: it hangs in the goal, and its price and sizes stand on
// the ground before it
// =====================================================================
// A phone's goal is as wide as the screen: the name is painted on the wall
// behind the net, the photos slide past before it, and the goal line shows
// which one hangs there. A computer hangs the first two side by side, one post
// next to the buying side; the others are boards laid on the ground.
//
// Everything on the ground is measured from the foot of the wall, `--foot`
// above the end of the first screen. The buying side stays while the photos
// pass, so it brings its own piece of wall and ground, in line with the
// goal's as long as both are at rest.
//
// The sizes are the boxes the player with the number stands behind: painted
// edge to edge, figures as on a shirt, the chosen one in white cloth.
// =====================================================================

import { GROUND, SHADE, shade, TILE } from "./pitch";
import { HOLDS } from "./spots";

const P = ".t1s[data-piece-stage=track]";
const CELL = `${P} .t1s-cell:nth-child(n)`;
const LADDER = `${P} .t1s-ask .t1-opts`;
const COLOURS = `${P} .t1s-ask .t1s-colours:not([data-pictured])`;
const RUNG = `${LADDER} .t1-opt`;

/** Behind a piece and its board, to the lower right, as the sun has it. */
const FALLS = `.9rem 1.15rem .1rem ${shade(34)}`;
/** The wall, laid from the screen's own edge (`--edge`, and `--off` where a part
 *  stands away from it), so that it runs on from one part to the next. */
const AT = "var(--edge) var(--off,0px) top 0";
const WALL = `background:${TILE} ${AT}/150rem var(--bk-surface);background-blend-mode:hard-light`;
/** On a black shop's wall one sees no shade: there the sun lights it. */
const LIT = `background:radial-gradient(70% 120% at 28% 0,color-mix(in srgb,var(--bk-ink) 30%,transparent),transparent) ${AT}/100vw 60rem no-repeat,${TILE} ${AT}/150rem var(--bk-surface);background-blend-mode:normal,hard-light`;

/** So many boxes in a row that no row but the last is short, and that one by
 *  one box at most. */
const COLUMNS = [1, 2, 3, 4, 5, 6, 4, 4, 5, 5, 6, 6]
  .map((columns, i) => `${LADDER}:not([data-wide]):has(>:nth-child(${i + 1}):last-child){--columns:${columns}}`)
  .join("");

export const STAGE = `
${P}{${SHADE};--edge:left;--t1-r:0;--t1-sheet:var(--bk-surface);--t1-on:var(--bk-cloth);--t1-on-text:var(--bk-on-cloth);--box:color-mix(in oklab,var(--bk-surface) 80%,var(--shade));--line:.3rem;--peek:4.25rem;--tube:.8rem;--cell:2.75rem;--ball:clamp(4.75rem,min(24vw,13.5svh),6.75rem);--lies:calc(var(--ball)*.5);--foot:1.4rem}
${P}[class*="direction:rtl"]{--edge:right}
${P}[data-asks]{--peek:10.5rem}
${Object.entries(HOLDS)
  .map(([piece, { ratio }]) => `${P} [data-hold=${piece}]{--ratio:${ratio}}`)
  .join("")}
${P} .t1k-tied{--ratio:inherit;position:relative;flex:none;aspect-ratio:var(--ratio,.8);-webkit-tap-highlight-color:transparent}
${P} .t1s-photo{position:absolute;inset:0;width:auto;height:auto}
${P} .t1s-photo:not(.t1k-board) img{object-fit:contain;filter:drop-shadow(${FALLS})}
${P} .t1k-board{box-shadow:0 0 0 1px ${shade(12)},${FALLS}}
${P} .t1k-board+[data-clip]{inset:.42rem}
${P} .t1k-cords[data-goal=ties]{transition:opacity .16s}
${P} .t1s-photos[data-loose]>.t1k-goal>.t1k-cords[data-goal=ties]{opacity:0}
${P} .t1k-shout{z-index:5;visibility:visible;opacity:0;scale:.6;color:var(--bk-chalk);text-align:center;filter:drop-shadow(.35rem .5rem 0 ${shade(55)});pointer-events:none;transition:opacity .18s,scale .18s}
${P} .t1k-shout>.fit{justify-content:center}
${P} [data-scored]>.t1k-goal>.t1k-shout{opacity:1;scale:1;transition:opacity .08s,scale .32s cubic-bezier(.3,1.7,.5,1)}
${P} .t1s-price{font-family:var(--bk-font-display);font-weight:900}
${P} .t1s-price small{font:700 .55em/1 var(--bk-font-body),sans-serif}
${P} .t1s-price s{font-family:var(--bk-font-body)}
${P} :is(.t1s-saved,.t1s-left){color:var(--bk-danger)}
${P} .t1s-notes li{border:0}
${P} .t1s-ask-name{font-weight:700}
:is(${LADDER},${COLOURS}){gap:var(--line);padding-block:var(--line);overflow:clip}
${LADDER}{--columns:1;grid-template-columns:repeat(var(--columns),minmax(0,1fr))!important}
${COLUMNS}
${LADDER}:not([data-wide]):has(>:nth-child(13)){grid-template-columns:repeat(auto-fit,minmax(3.5rem,1fr))!important}
${LADDER}[data-wide]{grid-template-columns:repeat(auto-fit,minmax(7rem,1fr))!important}
${RUNG}{min-height:4rem;padding:.25rem;border-radius:0;box-shadow:0 0 0 var(--line) var(--bk-chalk);background:${TILE} 30% 60%/90rem var(--box);background-blend-mode:hard-light;font-family:var(--bk-font-display);font-size:1.375rem;font-weight:900;line-height:1.1;white-space:nowrap;-webkit-tap-highlight-color:transparent}
${LADDER}[data-figures] .t1-opt{font-family:var(--bk-font-figures);font-size:min(1.75rem,calc((var(--row)/var(--columns) - .9rem)/(var(--chars,2)*.5)));font-weight:700}
${LADDER}[data-wide] .t1-opt{padding-inline:.6rem;font-size:1.125rem;line-height:1.3;white-space:normal}
${RUNG}[aria-pressed=true]{background:var(--bk-cloth);color:var(--bk-on-cloth)}
${RUNG}:disabled{background:linear-gradient(to top right,transparent calc(50% - .1rem),color-mix(in srgb,var(--bk-chalk) 70%,transparent) calc(50% - .1rem) calc(50% + .1rem),transparent calc(50% + .1rem)),${TILE} 30% 60%/90rem var(--box);background-blend-mode:normal,hard-light;color:color-mix(in srgb,var(--bk-ink) 55%,transparent);text-decoration:none}
${RUNG}:focus-visible{outline:3px solid currentColor;outline-offset:-6px}
${COLOURS}>.t1s-colour{min-height:3.25rem;box-shadow:0 0 0 var(--line) var(--bk-chalk)}
${COLOURS}>.t1s-colour[aria-pressed=true]{box-shadow:0 0 0 var(--line) var(--bk-chalk),inset 0 0 0 4px var(--bk-ink),inset 0 0 0 7px var(--bk-chalk)}
${P} [data-pictured]>.t1s-colour{border:.25rem solid #fdfbf7;box-shadow:0 0 0 1px ${shade(12)},.25rem .35rem .05rem ${shade(30)}}
${P} .t1s-ask[data-want] [role=group]{outline-offset:-3px}
@media (hover:hover){${RUNG}:not(:disabled,[aria-pressed=true]):hover{background:color-mix(in srgb,var(--bk-chalk) 26%,var(--box))}}
@media (max-width:1023px){
${P}{--row:100vw;--x:calc(100% - 1rem - var(--ball)/2);--side-end:right calc(1rem + var(--ball)*.03) top;overflow-x:clip}
${P}[class*="direction:rtl"]{--x:calc(1rem + var(--ball)/2);--side-end:left calc(1rem + var(--ball)*.03) top}
${P} .t1s-photos{z-index:1;display:flex;flex-direction:column;height:calc(clamp(min(100vw,21rem),calc(100svh - var(--t1-promo,0px) - var(--top) - var(--bar) - var(--peek)),170vw) + var(--over,0px));padding:calc(var(--over,0px) + 1rem + var(--tube)) 0 var(--foot)}
${P} .t1s-photos::before{content:"";position:absolute;inset:0 0 var(--foot);z-index:-1;${WALL}}
[data-bk-scheme=dark] ${P} .t1s-photos::before{${LIT}}
${P} .t1s-over{flex:none;display:block;--fit-max:calc(min(4.5rem,10.5svh));padding:0 1.5rem;font-weight:900;line-height:1.05;text-align:center}
${P} .t1s-over[style*="--rows:2"]{--fit-max:min(3rem,6.5svh)}
${P} [data-lies]>.t1s-over{--fit-max:min(7rem,12.5svh)}
${P} .t1s-over .fit{justify-content:center}
[data-bk-scheme=dark] ${P} .t1s-over{color:var(--bk-primary-display)}
${P} .t1s-track{--room:100cqw;position:relative;z-index:3;flex:1;height:auto;min-height:0;margin-block:-2rem;padding-block:2rem;container-type:size}
${CELL}{display:grid;place-items:center;width:var(--room);padding:0;overflow:visible}
${P} .t1k-tied{width:min(calc(var(--room) - 3.5rem),calc((100cqh - 1.75rem)*var(--ratio,.8)))}
${P} .t1k-goal{top:calc(var(--over,0px) + .5rem + var(--tube)/2);bottom:calc(var(--foot) - 1.15rem);inset-inline:calc(var(--tube)/2)}
${P} .t1k-shout{--fit-max:min(46vw,24svh);top:54%;inset-inline:.25rem}
${P} .t1k-ball{left:calc(var(--x) - var(--ball)/2)}
${P} .t1k-ball-shadow{left:calc(var(--x) + var(--ball)*.18)}
${P} .t1s-marks{z-index:4}
${P} .t1s-marks i{height:.5rem;background:none}
${P} .t1s-marks [aria-current] i{background:var(--bk-chalk)}
${P} .t1s-photos:has(.t1s-marks) [data-clip-badge]{bottom:.5rem}
${P} .t1s-say{position:relative;isolation:isolate;padding:0 1rem 1.75rem}
${P} .t1s-say::before{content:"";position:absolute;inset:calc(var(--foot)*-1) 0 0;z-index:-1;--spot:radial-gradient(closest-side,var(--bk-chalk) 95%,transparent) var(--side-end) calc(var(--lies) + var(--ball)*.27)/calc(var(--ball)*.94) calc(var(--ball)*.19) no-repeat;${GROUND};-webkit-mask:linear-gradient(#000 60%,transparent);mask:linear-gradient(#000 60%,transparent)}
${P}:has(.t1s-marks){--painted:color-mix(in srgb,var(--bk-chalk) 38%,transparent)}
${P} .t1s-sign{display:none}
${P} .t1s-name{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
${P}[data-poster] .t1s-top{display:flex;align-items:center;min-height:4rem;padding-inline-end:calc(var(--ball) + .75rem)}
${P}[data-poster] .t1s-price{flex:1;flex-direction:row;align-items:baseline;font-size:2.125rem;line-height:1.2}
${P} .t1s-ask{margin-top:0}
${P} .t1s-ask+.t1s-ask{margin-top:.5rem}
${P} .t1s-ask-name{min-height:2rem}
${P} .t1s-guide{min-height:2rem}
${P} .t1s-ask>[role=group]{margin-inline:-1rem}
${P} .t1s-ask>[data-pictured]{margin-inline:0;padding-block:.25rem .5rem}
}
@media (min-width:640px) and (max-width:1023px){
${P}{--row:100vw;--ball:clamp(5.5rem,11svh,7.5rem)}
${P} .t1s-track:has(>:nth-child(2)){--room:50cqw}
${P} .t1s-say{padding-inline:2rem}
${P} .t1s-ask>[role=group]{margin-inline:-2rem}
${P} .t1s-ask>[data-pictured]{margin-inline:0}
}
@media (min-width:1024px){
${P}{--row:var(--panel);--foot:clamp(7.5rem,17.5svh,13rem);--tube:1.05rem;--cell:max(3.25rem,3.4vw);--ball:clamp(5.75rem,13svh,10rem);--px:2vw;--wall:calc(var(--h) + var(--over,0px) - var(--foot));overflow:clip}
${P} .t1s-side{--off:calc(var(--panel)*-1);position:relative;isolation:isolate}
${P} :is(.t1s-side,.t1s-panel-in)::before{content:"";position:absolute;z-index:-1;inset:0 0 auto;height:var(--wall);${WALL}}
[data-bk-scheme=dark] ${P} :is(.t1s-side,.t1s-panel-in)::before{${LIT}}
${P} :is(.t1s-side,.t1s-panel-in)::after{content:"";position:absolute;z-index:-1;inset:var(--wall) 0 auto;height:calc(var(--foot) + 3rem);${GROUND};-webkit-mask:linear-gradient(#000 60%,transparent);mask:linear-gradient(#000 60%,transparent)}
${P} .t1s-panel-in{isolation:isolate}
${P} .t1s-panel-in::before{top:calc(var(--over,0px)*-1)}
${P} .t1s-panel-in::after{top:calc(var(--h) - var(--foot))}
.t1s-over{display:none}
${CELL}{z-index:3;container-type:size;display:grid;place-items:center;grid-column:auto;aspect-ratio:1/1.12;height:auto;padding:0;overflow:visible}
${P} .t1k-tied{width:min(calc(100cqw - 5rem),calc((100cqh - 4rem)*var(--ratio,.8)))}
${CELL}:nth-child(-n+2){aspect-ratio:auto;height:calc(var(--h) + var(--over,0px));padding:calc(var(--over,0px) + .75rem + var(--tube)) 0 calc(var(--foot) - .5rem)}
${CELL}:nth-child(-n+2)>.t1k-tied{width:min(calc(100cqw - 2.5rem),calc((100cqh - 4rem)*var(--ratio,.8)))}
${CELL}:first-child{padding-inline-start:calc(var(--px) + var(--tube))}
${CELL}:nth-child(2){padding-inline-end:calc(var(--px) + var(--tube))}
${CELL}:only-child{grid-column:1/-1;padding-inline-end:calc(var(--px) + var(--tube))}
${CELL}:nth-child(4n+3)>.t1k-tied{rotate:-1.6deg}
${CELL}:nth-child(4n+4)>.t1k-tied{rotate:1.3deg}
${CELL}:nth-child(4n+5)>.t1k-tied{rotate:.9deg}
${CELL}:nth-child(4n+6)>.t1k-tied{rotate:-1deg}
${P} .t1k-goal{grid-area:1/1/2/3;top:calc(var(--over,0px) + .75rem + var(--tube)/2);bottom:calc(var(--foot) - 1.15rem);inset-inline:calc(var(--px) + var(--tube)/2)}
${P} .t1k-shout{--fit-max:min(24vw,46svh);top:52%;inset-inline:0}
${P} :is(.t1k-ball,.t1k-ball-shadow){grid-area:1/1/2/3}
${P} .t1s-track{position:static}
${P} .t1s-name{font-size:1rem;font-weight:900;line-height:1.08}
${P} .t1s-name>span:first-child{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
${P} .t1s-sign{--fit-max:min(5.6vw,10svh)}
[data-bk-scheme=dark] ${P} .t1s-sign{color:var(--bk-primary-display)}
${P} .t1s-price{margin-top:.5rem;font-size:clamp(1.875rem,2.5vw,3.25rem);line-height:1.2}
${P} .t1s-say{padding-bottom:calc(var(--foot) - var(--bar) + .75rem + var(--t1-promo,0px))}
${P} .t1s-ask>[role=group]{margin-inline:calc(clamp(1.5rem,2.1vw,2.25rem)*-1)}
${P} .t1s-ask>[data-pictured]{margin-inline:0}
}
`;
