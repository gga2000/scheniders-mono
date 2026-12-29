// The menu: the pitch from above, a department on each of its stripes. On a
// phone the stripes run across the screen, on a computer they are columns that
// end at the corner of the pitch. There the ball lies as for a corner kick, and
// it rolls to the department under the mouse. A shop without departments has
// the same corner beside its links.
//
// A shop's own cut-out lies whole on its stripe; any other photo is a board
// with a white rim, as everywhere in this shop.

import { flat, MOWN, MOWN_IN_THE_DARK, SHADE, shade, TILE } from "./pitch";

const MENU_BOX = ".t1-head .t1-menu";
const ROOMS = ".t1-head .t1-menu-rooms";
const WORD = ".t1-head .t1-menu-word";
const PHOTO = ".t1-head .t1-menu-photo";
/** The links under the departments, and those of a shop that has none. */
const LINKS = ".t1-head .t1-menu-links";
const ALONE = `${LINKS}:only-of-type`;

const CUT = `[src*="t1_track%2Fp"]`;
/** Our boot and running shoe: twice as wide as they are high. */
const LYING = `:is([src*="t1_track%2Fp2."],[src*="t1_track%2Fp5."])`;
const SPRINGS = "linear(0,.32 9%,.78 20%,1.03 31%,1.06 38%,1.02 52%,.995 66%,1)";
const ROLLS = ".6s cubic-bezier(.3,.8,.35,1)";

const PLASTER = `${TILE} 30% 60%/150rem`;
const PAINT = flat("var(--bk-chalk)");
const GOAL_LINE = `${PAINT} 0 100%/100% var(--line) no-repeat`;
/** The corner of the pitch, at the reading end: goal line, sideline, arc. */
const CORNER = `${GOAL_LINE},${PAINT} var(--side) 0/var(--line) 100% no-repeat,radial-gradient(circle at var(--side) 100%,transparent calc(var(--arc) - var(--line)),var(--bk-chalk) calc(var(--arc) - var(--line) + 1px) calc(var(--arc) - 1px),transparent var(--arc))`;

/** The most departments a menu shows (`DRAWER_CATEGORY_LIMIT`). */
const MOST = 6;
/** The column whose department is pointed at, counted from the first. */
const POINTED = Array.from({ length: MOST }, (_, i) => {
  const column = `>li:nth-child(${i + 1})`;
  return `${ROOMS}:has(${column}:hover,${column} :focus-visible){--at:${i + 1}}`;
}).join("\n");

/** The ball at rest at the reading end of a ground, and its shadow. */
const ballOn = (ground: string) => `
${ground}{position:relative}
${ground}::before,${ground}::after{content:"";position:absolute;bottom:calc(var(--line) + .5rem);inset-inline-end:calc(var(--line) + .5rem);width:var(--ball);height:var(--ball);border-radius:50%;pointer-events:none}
${ground}::before{translate:16% 20%;background:${shade(38)}}
${ground}::after{background:url(/looks/t1/goal-ball.webp) 0 0/1200% 100%}`;

export const MENU = `
@property --t1k-frame{syntax:"<integer>";inherits:false;initial-value:0}
${MENU_BOX}{${SHADE};${MOWN};--line:.55rem;--side:100%;--way:-1;--ball:4.25rem;--arc:calc(var(--ball)*1.25 + 1rem + var(--line));background-blend-mode:hard-light}
.t1-head[class*="direction:rtl"] .t1-menu{--side:0%;--way:1}
[data-bk-scheme=dark] ${MENU_BOX}{${MOWN_IN_THE_DARK}}
.t1-head .t1-menu-scrim{${SHADE};background:${shade(58)}}
${ROOMS}{padding-bottom:var(--line);background:${PLASTER},${GOAL_LINE},repeating-linear-gradient(180deg,var(--stripe) 0 calc(100%/var(--n)),var(--lane) 0 calc(200%/var(--n))) content-box;background-blend-mode:hard-light,normal,normal}
${WORD}{--fit-max:calc(min(5rem,14svh,48vw/(var(--longest)*.46))/var(--stack));font-weight:900;line-height:max(1.08,var(--bk-display-leading,0))}
${PHOTO}{background:none;overflow:visible}
${PHOTO}:has(${CUT}){width:47%;height:calc(100% + .5rem);margin-block:-.25rem;filter:drop-shadow(.5rem .6rem .05rem ${shade(36)})}
${PHOTO} img${CUT}{--turn:5deg;object-fit:contain;rotate:var(--turn)}
${ROOMS}>:nth-child(even) img${CUT}{--turn:-6deg}
${PHOTO} img${LYING}{--turn:-14deg}
${PHOTO}:not(:has(${CUT})){width:auto;height:calc(100% - 1.5rem);aspect-ratio:1;margin-inline:.25rem 1.5rem;border:.3rem solid #fdfbf7;background:#fdfbf7;box-shadow:0 0 0 1px ${shade(12)},.5rem .6rem .05rem ${shade(36)};rotate:2.5deg}
${ROOMS}>:nth-child(even) .t1-menu-photo:not(:has(${CUT})){rotate:-3deg}
${ballOn(LINKS)}
${ALONE}{flex:1;margin-inline-end:1rem;background:${PLASTER},${CORNER},var(--bk-surface);background-blend-mode:hard-light,normal,normal,normal}
${ALONE}+.t1-menu-end{padding-top:.75rem}
@media (min-width:1024px){
${MENU_BOX}{--line:.8rem;--band:clamp(7rem,22svh,12rem);--ball:min(clamp(3rem,4.6vw,6rem),var(--band)*.4);padding-bottom:0}
${ballOn(ROOMS)}
${ROOMS}{--at:var(--n);--off:calc((var(--n) - var(--at))*var(--way));container-type:inline-size;margin-bottom:1.75rem;padding-inline-end:var(--line);background:${PLASTER},${CORNER},repeating-linear-gradient(90deg,var(--stripe) 0 calc(100%/var(--n)),var(--lane) 0 calc(200%/var(--n))) content-box;background-blend-mode:hard-light,normal,normal,normal,normal}
${POINTED}
${ROOMS}::before,${ROOMS}::after{transform:translateX(calc(var(--off)*(100cqw - var(--line))/var(--n)))}
${ROOMS}::after{--t1k-frame:calc(var(--off)*44/var(--n));background-position:calc(var(--t1k-frame)*100%/11) 0}
${ROOMS}+.t1-menu-links::before,${ROOMS}+.t1-menu-links::after{content:none}
${ALONE}{margin-inline-end:2rem}
${WORD}{--band:inherit;--fit-max:calc(min(5.5rem,var(--band)*.44,((100vw - 20rem)/var(--n) - 2.5rem)/(var(--longest)*.46))/var(--stack));align-content:start;padding-inline:1.5rem 1rem}
${WORD}:only-child{margin-top:auto}
${PHOTO}:has(${CUT}){width:auto;height:min(46svh,26rem);margin:0;padding:clamp(1rem,2.6svh,2rem) clamp(.75rem,1.4vw,1.75rem) clamp(.5rem,1.4svh,1rem);filter:drop-shadow(.9rem 1.1rem .1rem ${shade(36)})}
${PHOTO} img${CUT}{position:relative!important}
${PHOTO} img${LYING}{--turn:-24deg;scale:1.06}
${PHOTO}:not(:has(${CUT})){height:min(calc(46svh - 3rem),23rem);max-width:calc(100% - 3rem);aspect-ratio:4/5;margin:1.75rem auto 1.25rem;border-width:.42rem;box-shadow:0 0 0 1px ${shade(12)},.9rem 1.1rem .1rem ${shade(36)}}
}
@media (min-width:1024px) and (hover:hover){
${ROOMS} a:hover img${CUT}{rotate:calc(var(--turn)*-.4);scale:1.06}
${ROOMS} a:hover img${LYING}{rotate:-10deg;scale:1.13}
}
@media (prefers-reduced-motion:no-preference){
${MENU_BOX}>ul::before{animation:t1k-shade-lands .8s .12s both}
${MENU_BOX}>ul::after{animation:t1k-ball-lands .8s .12s both}
}
@media (min-width:1024px) and (prefers-reduced-motion:no-preference){
${PHOTO} img${CUT}{transition:rotate .5s ${SPRINGS},scale .5s ${SPRINGS}}
${ROOMS}::before{transition:transform ${ROLLS}}
${ROOMS}::after{transition:transform ${ROLLS},--t1k-frame ${ROLLS}}
}
`;
