// The walk past the rail (`photo_passage`). The look's own photo is three
// women and the shadow they throw, lifted together from the wall they were
// taken at: so they pass in front of the shop's words, which are painted on
// the wall as large as it is, in any palette. While the page scrolls they
// walk on. A shop's own photo is a print on the rail instead.
//
// `--pic` is how high the photo is; it is `WALK` times as wide.

import { NARROW, WIDE } from "../windows";
import { BEAM, SHADE, TILE, WALL } from "./brass";

/** The walk photo: its width in heights, and where in it the floor begins. */
const WALK = 1.3817;
const FLOOR = 0.811;

/** The floor in the same sun: paler than the wall, brightest at its edge. */
const GROUND = "--ground:color-mix(in srgb,var(--bk-surface) 84%,#ece6d6);--edge:color-mix(in srgb,var(--bk-surface) 72%,#f4efe0)";

/** It runs out into the wall under it, slowly. */
const END_OF_FLOOR = "linear-gradient(#000 34%,rgb(0 0 0/.72) 56%,rgb(0 0 0/.26) 80%,transparent)";

export const PASSAGE = `
.t1r-pass{${SHADE};${GROUND};position:relative;isolation:isolate;display:grid;overflow:clip;color:var(--bk-ink);${WALL}}
[data-bk-scheme=dark] .t1r-pass{--ground:color-mix(in srgb,var(--bk-surface) 56%,var(--bk-ink));--edge:color-mix(in srgb,var(--bk-surface) 48%,var(--bk-ink))}
[data-bk-scheme=dark] .t1r-pass::before{content:"";position:absolute;inset:0;z-index:-2;${BEAM("-9rem", "10rem")}}
.t1r-pass[data-walk]::after{content:"";z-index:-1;background:${TILE} 0 -3rem/44rem 13rem,linear-gradient(var(--edge) .125rem,var(--ground) .1875rem);background-blend-mode:hard-light,normal;-webkit-mask-image:${END_OF_FLOOR};mask-image:${END_OF_FLOOR}}
.t1r-pass-title{color:var(--bk-primary-display)}
.t1r-pass-say{max-width:34rem;font-size:1.0625rem;font-weight:500;line-height:1.7;text-wrap:pretty}
.t1r-pass .t1r-go{position:relative;z-index:1}
.t1r-walk{--stride:calc(var(--pic)*.075);position:relative;height:var(--pic);width:calc(var(--pic)*${WALK});justify-self:left;pointer-events:none}
.t1r-walk>img{max-width:none}
.t1r-pass .t1r-bay{aspect-ratio:1/1.5;overflow:visible}
.t1r-pass .t1r-rod{inset-inline:-100vw}
@supports (animation-timeline:view()){
@media (prefers-reduced-motion:no-preference){
[data-store-root]:not([data-bk-motion=reduce]) .t1r-walk{animation:t1r-walk linear both;animation-timeline:view()}
[data-store-root]:not([data-bk-motion=reduce]) .t1r-pass .t1r-peg{animation:t1r-settle linear both;animation-timeline:view();animation-range:entry 0% cover 52%}
}
}
@keyframes t1r-walk{from{transform:translateX(var(--stride))}to{transform:translateX(calc(var(--stride)*-1))}}
@media ${NARROW}{
.t1r-pass{--pic:min(101vw,34rem);grid-template:repeat(4,auto)/minmax(0,1fr);padding-block:2.5rem 3rem}
.t1r-pass[data-walk]::after{grid-area:2/1/-1/1;margin-block:calc(var(--pic)*${FLOOR + 0.012}) -3rem}
.t1r-pass-words{display:contents}
.t1r-pass-words>*,.t1r-pass>:not(.t1r-pass-words){grid-column:1}
.t1r-pass-title{--fit-max:min(9rem,24vw);grid-row:1;padding-inline:1rem}
.t1r-walk{grid-row:2;margin:calc(var(--pic)*.012) 0 0 -3vw}
.t1r-pass-say{grid-row:3;padding:1.25rem 1rem 0}
.t1r-pass .t1r-go{grid-row:4;width:auto;margin:1.5rem 1rem 0}
.t1r-pass .t1r-bay{grid-row:2;justify-self:center;width:min(100%,32rem);margin-top:1rem}
}
@media ${WIDE}{
.t1r-pass{--tall:clamp(34rem,calc(100svh - 4.5rem),58rem);--pic:min(calc(var(--tall)*.88),52vw);grid-template:minmax(0,1fr)/minmax(0,1fr);min-height:var(--tall)}
.t1r-pass[data-walk]::after{grid-area:1/1;align-self:end;height:calc(var(--pic)*${(1 - FLOOR).toFixed(3)} + 3rem)}
.t1r-walk{grid-area:1/1;align-self:end;margin:0 0 3rem 2vw}
.t1r-pass-words{grid-area:1/1;justify-self:right;width:calc(100% - var(--pic)*${(WALK * 0.62).toFixed(3)} - 3vw);padding:3rem 2rem 3rem 0}
.t1r-pass-title{--fit-max:min(17rem,calc((var(--tall) - 16rem)/var(--lines)/1.14))}
.t1r-pass-say{margin-top:1.25rem}
.t1r-pass .t1r-go{width:min(100%,22rem);margin-top:2rem}
.t1r-pass:not([data-walk]){--bay:min(calc((var(--tall) - 5rem)/1.42),34vw)}
.t1r-pass .t1r-bay{grid-area:1/1;justify-self:left;align-self:start;width:var(--bay);margin:2rem 0 0 5vw}
.t1r-pass:not([data-walk]) .t1r-pass-words{align-self:center;width:calc(100% - var(--bay) - 9vw)}
}
`;
