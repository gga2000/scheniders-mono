// The thank-you page's opening: the shop's goal once more, with what was
// ordered in the net and the title on the wall behind it.
//
// The layers are those of `goal.css.ts`: title 0, net 1, frame 2, pieces 3,
// their cords 4, the ball's shadow 5, the ball 6. On a phone the goal stands
// above the words, on a computer it stays beside them.

import { FALLS } from "./goal.css";
import { CUT, GROUND, rim, shade } from "./pitch";
import { places } from "./spots";

const ROOT = "[data-store-root]";
const THANKS = "[data-dressed=thanks]";
const IN = ">div>[data-order-stage]";
const STAGE = `${ROOT} :is(${THANKS})${IN}`;
/** Where the shop lets things move. */
const MOVING = `${ROOT}:not([data-bk-motion=reduce]) ${THANKS}${IN}`;
const PIECES = `${STAGE}>[data-thanks-pieces]`;
const PARCEL = `${STAGE}>[data-order-parcel]`;
/** The title over one large thing, not between several. */
const OVER_ONE = `${STAGE}>h1:has(+:is([data-thanks-pieces="1"],[data-order-parcel]))`;
const hung = (of: number, piece: number) => `${STAGE}>[data-thanks-pieces="${of}"]>span:nth-child(${piece})`;

const ROLLS = ".7s cubic-bezier(.3,.6,.5,1) backwards";

export const THANKS_GOAL = `
${ROOT} ${THANKS}{--way:1}
${ROOT} ${THANKS}:is(:lang(ar),:lang(ckb),:lang(ku)){--way:-1}
${ROOT}[data-bk-scheme=dark] ${THANKS}>div{background:radial-gradient(75% 125% at 38% 0,color-mix(in srgb,var(--bk-ink) 32%,transparent),transparent) 0 0/100% 100svh no-repeat}
${STAGE}{--tube:.8rem;--px:0rem;--cell:2.75rem;--ball:clamp(4rem,min(20vw,11svh),8rem);--lies:calc(var(--ball)*.53);--foot:calc(var(--ball)*.93 + .75rem);--from:calc(var(--over) + .5rem + var(--tube)/2);--high:calc(var(--free) - .5rem - var(--tube)/2 - var(--foot) + 1.15rem);--run:calc(50vw + var(--ball));--turns:13;--next:0rem;container:t1k-stage/size}
${STAGE}::after{content:"";position:absolute;z-index:-1;inset:calc(100% - var(--foot)) 0 0;--spot:radial-gradient(closest-side,var(--bk-chalk) 95%,transparent) 50% calc(var(--lies) + var(--ball)*.27)/calc(var(--ball)*.94) calc(var(--ball)*.19) no-repeat;${GROUND};-webkit-mask:linear-gradient(#000 60%,transparent);mask:linear-gradient(#000 60%,transparent)}
${STAGE}>.t1k-goal{top:var(--from);inset-inline-start:calc(var(--px) + var(--next) + var(--tube)/2)}
${PIECES}{position:absolute;z-index:3;display:block;top:var(--from);bottom:calc(var(--foot) - 1.15rem);inset-inline:calc(var(--px) + var(--next) + var(--tube)/2) calc(var(--px) + var(--tube)/2)}
${PIECES}>span:nth-child(n){position:absolute;container-type:size;overflow:visible;animation:none}
${PIECES} img{object-fit:contain;filter:drop-shadow(${FALLS});-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
${PIECES} img:not(${CUT}){inset:0!important;margin:auto;width:min(100cqw,100cqh)!important;height:min(100cqw,100cqh)!important;object-fit:cover;filter:none;${rim(".42rem")};box-shadow:0 0 0 1px ${shade(12)},${FALLS}}
${STAGE}>h1{position:absolute;z-index:0;top:calc(var(--from) + var(--high)*.505);inset-inline:calc(var(--px) + var(--tube) + .25rem);width:auto;padding:0;translate:0 -50%;text-align:center}
${STAGE}>h1 .fit.fit{--fit-max:calc(var(--high)*(.24 + .12/var(--stack))/var(--stack))}
${STAGE}>h1 .fit{justify-content:center}
${OVER_ONE}{top:calc(var(--from) + var(--high)*.18)}
${OVER_ONE} .fit.fit{--fit-max:calc(var(--high)*.32/var(--stack))}
${PARCEL}{position:absolute;z-index:3;margin:0;top:calc(var(--from) + var(--high)*.36);bottom:calc(var(--foot) - .9rem);inset-inline:var(--tube);filter:drop-shadow(1.3rem 1.1rem .1rem ${shade(34)})}
${PARCEL} .bk-parcel-shadow{display:none}
@container t1k-stage (max-aspect-ratio:5/4){
${places("phone", hung)}
${STAGE}:has(>[data-thanks-pieces]>:nth-child(2)>img:not(${CUT}))>h1 .fit.fit{--fit-max:calc(var(--high)*(.18 + .12/var(--stack))/var(--stack))}
}
@container t1k-stage (min-aspect-ratio:5/4){
${places("wide", hung)}
${STAGE}>h1:nth-child(n){top:calc(var(--from) + var(--high)*.47);inset-inline:31%}
${STAGE}>h1:nth-child(n) .fit.fit{--fit-max:min(27vw,calc(var(--high)*.6/var(--stack)))}
${OVER_ONE}:nth-child(n){inset-inline:46% 5%}
}
@media (min-width:1024px){
@container t1k-stage (min-aspect-ratio:5/4){
${places("beside", hung)}
${STAGE}>h1:nth-child(n){top:calc(var(--from) + var(--high)*.27);inset-inline:44.5% 6.5%}
${STAGE}>h1:nth-child(n) .fit.fit{--fit-max:calc(var(--high)*(.35 + .11/var(--stack))/var(--stack))}
${OVER_ONE}:nth-child(n){top:calc(var(--from) + var(--high)*.47);inset-inline:47% 6.5%}
${OVER_ONE}:nth-child(n) .fit.fit{--fit-max:calc(var(--high)*.6/var(--stack))}
${PARCEL}{top:calc(var(--from) + var(--high)*.22);inset-inline:8% 52%}
}
${STAGE}{--tube:1.05rem;--px:2vw;--cell:max(3.25rem,3.4vw);--ball:clamp(5.75rem,13svh,10rem);--foot:clamp(7.5rem,17.5svh,13rem);--run:calc((100vw - var(--o-panel-w))/2 + var(--ball));--turns:22;--next:2.5rem}
${STAGE}::after{-webkit-mask:linear-gradient(#000 60%,transparent),linear-gradient(calc(90deg*var(--way)),transparent,#000 calc(var(--px) + var(--next)));mask:linear-gradient(#000 60%,transparent),linear-gradient(calc(90deg*var(--way)),transparent,#000 calc(var(--px) + var(--next)));-webkit-mask-composite:source-in;mask-composite:intersect}
}
@media (prefers-reduced-motion:no-preference){
${MOVING}>.t1k-ball{animation:t1k-runs-up ${ROLLS}}
${MOVING}>.t1k-ball>i{animation:t1k-turns-up ${ROLLS}}
${MOVING}>.t1k-ball-shadow{animation:t1k-shade-runs-up ${ROLLS}}
${MOVING}:not([data-in])>h1[data-i18n-field=heading_i18n]{animation:t1k-cries .3s cubic-bezier(.3,1.5,.5,1) 1.4s backwards}
${MOVING}>[data-thanks-pieces]>span:nth-child(n){animation:t1k-comes .3s backwards}
}
@keyframes t1k-runs-up{from{translate:calc(var(--way)*-1*var(--run)) 0}}
@keyframes t1k-shade-runs-up{from{translate:calc(-50% - var(--way)*var(--run)) -50%}}
@keyframes t1k-turns-up{from{--t1k-frame:calc(var(--way)*-1*var(--turns))}}
@keyframes t1k-cries{from{opacity:0;scale:.6}}
@keyframes t1k-comes{from{opacity:0}}
`;
