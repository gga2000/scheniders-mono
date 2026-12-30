// Who the shop is. A hand sets the ball down on its white spot: the shop lays
// it there, the shopper shoots. The photo is cut out with its own shadow and
// stands on the page's ground, so it fits a shop of any colour. The arm comes
// in from the right and the sun from the left, so on a computer it stands at
// the right in every language.
//
// A shop's own photo is a large board with a white rim, standing on the same
// ground with the ball beside it.

import { PHOTO, TOLD } from "../pages.css";
import { BALL, GROUND, rim, shade } from "./pitch";

const ROOT = "[data-store-root]";
const RTL = ":has(.items-end.text-right)";
const WORDS = "div>div:first-child";

const ITS = ':has([src*="t1_track%2Fabout"],[src*="t1_track/about"])';
const OURS = `${TOLD}${ITS}`;
const HAND = `${OURS}${PHOTO.slice(TOLD.length)}`;
const THEIRS = `${TOLD}:not(${ITS})`;
const BOARD = `${THEIRS}${PHOTO.slice(TOLD.length)}`;
const HUNG = `${THEIRS}>div:has(>:nth-child(2))`;
/** Words alone: on a computer the ball stands on its spot at their far side. */
const ALONE = `${TOLD}>div:not(:has(>:nth-child(2)))`;

/** Our photo, in shares of its width: its height, where the wall meets the
 *  ground, how wide the ball is, and where it touches the ground, from the
 *  photo's right side and its top. */
const SCENE = { high: 0.6663, wall: 0.4664, ball: 0.3895, fromRight: 0.6476, touches: 0.6351 };
const pic = (share: number) => `var(--pic)*${share}`;

/** The ground ends in the wall's own colour; only the plaster has to fade. */
const ENDS = "linear-gradient(#000 calc(100% - 3rem),transparent)";

/** In a dark shop the sun falls on the wall behind it. */
const DAWNS = "linear-gradient(transparent,#000 9rem calc(100% - 9rem),transparent calc(100% - 3rem))";
const LIT = `${ROOT}[data-bk-scheme=dark] ${TOLD.slice(ROOT.length + 1)}>div:has(>:nth-child(2))::after`;
/** The white spot a ball stands on. */
const SPOT = "radial-gradient(closest-side,var(--bk-chalk) 95%,transparent)";
const LIVE = `${ROOT}:not([data-bk-motion=reduce]) ${HAND.slice(ROOT.length + 1)}`;

export const STORY = `
${TOLD}{--q-size:clamp(2.75rem,15vw,4.5rem);overflow:clip}
${TOLD}>div{position:relative;isolation:isolate}
${OURS}{--d:calc(${pic(SCENE.ball)})}
${HAND}{justify-self:right;width:var(--pic);aspect-ratio:${1 / SCENE.high};background:none;overflow:visible;pointer-events:none}
${OURS} img{object-fit:contain!important}
:is(${OURS}>div,${HUNG},${ALONE})::before{content:"";position:absolute;z-index:-1;${GROUND};-webkit-mask:${ENDS};mask:${ENDS}}
${OURS}>div::before{--spot:${SPOT} calc(100% - ${pic(SCENE.fromRight)} + var(--d)*.55) calc(${pic(SCENE.touches - SCENE.wall)} - var(--d)*.155)/calc(var(--d)*1.1) calc(var(--d)*.22) no-repeat}
${LIT}{content:"";position:absolute;z-index:-2;inset:0;background:radial-gradient(70% 80% at 60% 40%,color-mix(in srgb,var(--bk-ink) 38%,transparent),transparent);-webkit-mask:${DAWNS};mask:${DAWNS}}
${BOARD}{--ball:clamp(4.5rem,18vw,8.5rem);overflow:visible;${rim(".6rem")};box-shadow:0 0 0 1px ${shade(12)},1.1rem .9rem .1rem ${shade(32)}}
${BOARD}::before,${BOARD}::after{content:"";position:absolute;z-index:1;bottom:-1.7rem;width:var(--ball);height:var(--ball);border-radius:50%}
${BOARD}::before{translate:16% 20%;background:${shade(38)}}
${BOARD}::after{${BALL}}
@media (max-width:1023px){
${TOLD}>div{grid-template:auto auto auto auto auto/minmax(0,1fr)}
${OURS}{--pic:min(110vw,46rem)}
${OURS}{--lit:calc(${pic(SCENE.high - SCENE.wall)} + 1.5rem)}
${HAND}{margin-top:1rem}
${OURS}>div::before{grid-area:3/1/-1/2;inset:calc(1rem + ${pic(SCENE.wall)}) 0 calc(var(--q-end,3rem)*-1)}
${BOARD}{justify-self:left;width:min(78vw,30rem);aspect-ratio:1;margin:1.5rem 0 2.75rem 1rem}
${BOARD}::before,${BOARD}::after{left:calc(100% - var(--ball)*.35)}
${HUNG}::before{--lit:7rem;grid-area:4/1/-1/2;inset:-6rem 0 calc(var(--q-end,3rem)*-1)}
}
@media (min-width:1024px){
${TOLD}{--q-size:clamp(3.75rem,8.2vw,11rem)}
${LIT}{inset:0 -2rem}
${TOLD}>div{grid-template-rows:minmax(auto,1fr) var(--foot)}
${OURS}{--pic:min(58vw,(var(--q-tall) - 4rem)/${SCENE.high});--foot:calc(${pic(SCENE.high - SCENE.wall)} + 3rem);padding:0 0 0 2rem}
${OURS}>div{grid-template-columns:minmax(0,1fr) calc(var(--pic)*.88)}
${OURS}${RTL}>div{grid-template-columns:calc(var(--pic)*.88) minmax(0,1fr)}
${OURS}${RTL}>${WORDS}{grid-area:1/2}
${HAND}{grid-area:1/2/3/3;align-self:end;margin-bottom:3rem}
${OURS}${RTL}>div>div:nth-child(2){grid-area:1/1/3/2}
:is(${OURS}>div,${HUNG})::before{grid-area:2/1/3/3;inset:0 0 0 -2rem}
${THEIRS}{--foot:clamp(7.5rem,17.5svh,12rem)}
${BOARD}{--board:min(40vw,var(--q-tall) - var(--foot) - .6rem);grid-area:1/2/3/3;align-self:end;justify-self:center;width:var(--board);height:var(--board);margin-bottom:calc(var(--foot) - 1.9rem)}
${BOARD}::before,${BOARD}::after{inset-inline-start:calc(var(--ball)*-.6)}
${HUNG}::before{inset:0 -2rem}
${ALONE}{--foot:clamp(9rem,24svh,14rem);--d:clamp(9rem,26svh,14rem);--far:15vw;--at:calc(100% - var(--far));--falls:calc(100% - var(--far) + var(--d)*.95)}
${TOLD}${RTL}>div:not(:has(>:nth-child(2))){--at:var(--far);--falls:calc(var(--far) + var(--d)*.55)}
${ALONE}::before,${ALONE}::after{grid-area:2/1}
${ALONE}::before{inset:0 -2rem;--spot:radial-gradient(closest-side,${shade(58)} 92%,transparent) var(--falls) calc(var(--foot)*.5 - var(--d)*.12)/calc(var(--d)*1.5) calc(var(--d)*.18) no-repeat,${SPOT} var(--at) calc(var(--foot)*.5 - var(--d)*.11)/calc(var(--d)*1.1) calc(var(--d)*.22) no-repeat}
${ALONE}::after{content:"";position:absolute;inset-inline-end:calc(var(--far) - 2rem + var(--d)*.05);bottom:calc(var(--foot)*.5 - var(--d)*.03);width:var(--d);height:var(--d);border-radius:50%;${BALL}}
}
@media (prefers-reduced-motion:no-preference){
${LIVE}{animation:t1k-sets-down .9s cubic-bezier(.16,.84,.3,1) backwards}
}
@keyframes t1k-sets-down{from{translate:62% 0}}
`;
