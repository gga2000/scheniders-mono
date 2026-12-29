// The row of women under the rail, and the brass bar that measures them
// (`length_guide`). `--h` is the height of the tallest photo; along the row
// everything is measured in it. `--at` and `--head` say where the bar is and
// how high it rests (`use-row` writes them), and `--side` is 1 in a shop read
// from the left and -1 in one read from the right: the shortest woman always
// stands where a line begins. Shadows fall to the lower right either way.

import { BEAM, brass, SHADE, shade, WALL } from "./brass";
import { NARROW, WIDE } from "./spots";

export const ROW = `
.t1r-stand{${SHADE};position:relative;isolation:isolate;overflow:clip;color:var(--bk-ink);${WALL}}
[data-bk-scheme=dark] .t1r-stand::before{content:"";position:absolute;inset:0;z-index:-1;${BEAM("12vw")}}
.t1r-how{margin-top:.25rem;font-size:1rem;line-height:1.6}
.t1r-yard{position:relative;container-type:size;touch-action:pan-y;user-select:none;-webkit-user-select:none;cursor:grab;-webkit-tap-highlight-color:transparent}
.t1r-yard[data-held]{cursor:grabbing}
.t1r-yard:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-6px}
.t1r-set{--rh:.75rem;--sx:1.125rem;--sy:1.25rem;--rod:.5rem;--way:min(var(--most),calc(var(--h)*var(--pitch)*(var(--n) - 1)));--bar:calc(50cqw + var(--way)*(var(--at)/var(--steps) - .5));position:absolute;inset:0}
.t1r-set>.t1r-rod{top:var(--rod)}
.t1r-way{position:absolute;width:var(--way);visibility:hidden}
.t1r-women{position:absolute;bottom:0;inset-inline-start:0;width:0;height:var(--h);transform:translateX(calc(var(--side)*(var(--bar) - var(--h)*(var(--edge) + var(--at)*var(--pitch)))));will-change:transform}
.t1r-women li{position:absolute;bottom:0;inset-inline-start:calc(var(--h)*(var(--edge) + var(--i)*var(--pitch)));z-index:var(--i);width:0;height:100%;transform:scale(var(--k));transform-origin:50% 100%;transition:transform .45s cubic-bezier(.3,1.5,.5,1);cursor:pointer}
.t1r-women li[data-on]{z-index:9;transform:scale(calc(var(--k)*1.05))}
.t1r-women img{position:absolute;bottom:0;left:0;width:auto;max-width:none;height:100%;transform:translateX(-50%)}
.t1r-women li::before{content:"";position:absolute;bottom:-.375rem;left:calc(var(--h)*-.17);width:calc(var(--h)*.42);height:.875rem;border-radius:50%;background:radial-gradient(closest-side,${shade(70)},transparent)}
.t1r-women[data-shade]{pointer-events:none}
.t1r-women[data-shade] li::before{content:none}
.t1r-women[data-shade] img{opacity:.36;filter:brightness(0) blur(.75px);transform:translateX(-50%) matrix(1,0,-.2,.9,0,0);transform-origin:50% 100%}
.t1r-gauge{position:absolute;top:calc(var(--rod) + var(--rh)*.5);bottom:0;inset-inline-start:0;width:0;transform:translateX(calc(var(--side)*var(--bar)));will-change:transform;pointer-events:none}
.t1r-collar{position:absolute;top:-.8125rem;left:-.5625rem;width:1.125rem;height:1.625rem;background:${brass("to right")}}
.t1r-tube{position:absolute;inset:0 -8rem;overflow:hidden}
.t1r-fall{position:absolute;bottom:0;left:50%;width:0;height:0;transform:translateY(calc(var(--h)*var(--head)*-1));will-change:transform}
.t1r-pole{position:absolute;bottom:0;left:-.25rem;width:.5rem;height:60rem;background:${brass("to right")}}
.t1r-plate{position:absolute;bottom:0;left:-2.25rem;width:4.5rem;height:.625rem;background:${brass()}}
.t1r-cm{position:absolute;bottom:1.5rem;left:0;display:flex;align-items:baseline;gap:.3125rem;height:2.5rem;padding-inline:.75rem;transform:translateX(-50%);background:#fdfdf8;color:#22270f;font-size:1.3125rem;font-weight:900;line-height:2.5rem;white-space:nowrap}
.t1r-cm small{font-size:.875rem}
.t1r-gauge[data-shade]{translate:var(--sx) var(--sy);opacity:.42;filter:blur(1px)}
.t1r-gauge[data-shade] i,.t1r-gauge[data-shade] .t1r-cm{background:var(--shade);color:transparent}
.t1r-size{font-weight:900;line-height:1;unicode-bidi:isolate}
.t1r-size bdi{display:block}
.t1r-told b,.t1r-told span{display:block}
.t1r-mine{display:grid;grid-template-columns:1fr 1fr;padding-bottom:2rem}
.t1r-mine a{display:block;padding-bottom:1.5rem;text-align:center}
.t1r-mine a:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1r-mine-name{display:block;padding-inline:.75rem;font-size:1rem;font-weight:600;line-height:1.45;unicode-bidi:isolate}
.t1r-mine-price{font-size:1.25rem;font-weight:900;line-height:1.5}
@media (prefers-reduced-motion:no-preference){
.t1r-size bdi{animation:t1r-in .25s cubic-bezier(.2,.7,.2,1)}
}
@media (prefers-reduced-motion:reduce){.t1r-women li{transition:none}}
@media ${NARROW}{
.t1r-ask{padding:1.25rem 1rem 0;text-align:center}
.t1r-ask>.t1r-words{--fit-max:calc(min(4rem,13svh)/var(--long))}
.t1r-yard{height:calc(clamp(30rem,calc(100svh - 3.5rem),46rem) - 12.75rem);margin-top:.75rem}
.t1r-set{--edge:.3;--pitch:.365;--most:56cqw;--h:min(calc((100cqh - 6rem)/1.05),118cqw)}
.t1r-set>.t1r-rod{inset-inline:-2rem}
.t1r-set>.t1r-rod>i{display:none}
.t1r-ans{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;column-gap:.625rem;padding:1rem 1rem 1.25rem}
.t1r-ans::before{content:"";position:absolute;z-index:-1;inset:-1.625rem 0 0;background:linear-gradient(${shade(12)},transparent)}
.t1r-size{font-size:min(4rem,17vw)}
.t1r-size[data-long]{font-size:min(2.25rem,9.5vw)}
.t1r-told{font-size:.9375rem;line-height:1.45}
.t1r-told b{font-size:1.0625rem}
.t1r-ans .t1r-go{width:auto;font-size:min(1.1875rem,5vw)}
}
@media ${WIDE}{
.t1r-stand{--foot:5rem;--tall:clamp(36rem,calc(100svh - 4.5rem),56rem);--num:clamp(5rem,16svh,10rem);display:grid;grid-template:auto minmax(1.5rem,1fr) auto/minmax(0,69fr) minmax(0,31fr);min-height:var(--tall);padding-bottom:var(--foot)}
.t1r-yard{grid-area:1/1/-1/2;margin-top:3.5rem}
.t1r-set{--edge:.25;--pitch:.36;--most:calc(100cqw - var(--h)*.5);--h:min(calc((100cqh - 6rem)/1.05),max(calc(100cqw/((var(--n) - 1)*.36 + .5)),52cqh))}
.t1r-set>.t1r-rod{inset-inline:-2rem 0}
.t1r-ask{grid-area:1/2;padding:2.5rem 2rem 0 0;padding-inline:2.5rem 2rem;line-height:1.02}
.t1r-ask>.t1r-words{--fit-max:min(11rem,calc((var(--tall) - var(--foot) - var(--num) - 15rem)/var(--short)/1.02))}
.t1r-ans{grid-area:3/2;display:flex;flex-wrap:wrap;align-items:center;column-gap:1.25rem;padding-inline:2.5rem 2rem}
.t1r-stand::after{content:"";position:absolute;z-index:-1;inset:auto 0 0;height:calc(var(--foot) + 1.75rem);background:linear-gradient(${shade(12)},transparent)}
.t1r-size{font-size:var(--num)}
.t1r-size[data-long]{font-size:calc(var(--num)*.5)}
.t1r-told{flex:1 1 9.5rem;font-size:1.125rem;line-height:1.5}
.t1r-told b{font-size:1.375rem}
.t1r-ans .t1r-go{flex:1 0 100%;margin-top:1.25rem}
}
@media (min-width:1200px){.t1r-ask>.t1r-words{--fit-max:min(11rem,calc((var(--tall) - var(--foot) - var(--num) - 11rem)/var(--short)/1.02))}}
`;

/** One stretch of the rail with one piece on it (`Bay`). */
export const BAY = `
.t1r-bay{--sx:calc(var(--w)*.075);--sy:calc(var(--w)*.085);--rh:.5rem;--w:120cqw;--pw:85cqw;position:relative;display:block;aspect-ratio:1/1.83;container-type:inline-size;overflow:clip}
.t1r-bay>.t1r-rod{top:.75rem;inset-inline:0}
.t1r-bay>.t1r-rod::before{inset-inline:-3rem}
.t1r-peg{position:absolute;top:calc(.75rem - var(--w)*.019);left:calc(50% - var(--w)*.31);width:calc(var(--w)*.62);height:calc(var(--w)*1.4)}
`;
