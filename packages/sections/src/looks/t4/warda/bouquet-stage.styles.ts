import { MOODS_CSS, SATIN } from "./styles";

// The word fills the line on a phone, where only its foot goes behind the
// leaves, and the room beside the bouquet on a computer (`--room`), whatever
// its length. A merchant's whole sentence takes two lines instead of one
// small one. Under the ribbon a link with a long name goes below its line, or
// the line would stand in a thin column beside it.
export const STAGE_CSS = `${MOODS_CSS}
.t4bs{position:relative;background:var(--g);color:var(--i);transition:background-color .7s ease,color .5s ease;overflow:hidden}
.t4bs-stage{--h:clamp(25rem,calc(100svh - 17.5rem),44rem);--room:88vw;position:relative;height:var(--h);overflow:hidden}
.t4bs-word{position:absolute;inset-inline:0;top:-.5rem;text-align:center;font-family:var(--bk-font-display);font-weight:700;font-size:min(35vw,var(--h)*.2 + 1.9rem,var(--room)/(var(--len)*var(--t4-face,1)));line-height:1.45;--t4-marked:1.45;white-space:nowrap;animation:t4bs-word .8s cubic-bezier(.2,.8,.2,1)}
.t4bs-word[data-sentence]{white-space:normal;text-wrap:balance;font-size:max(1.75rem,var(--room)/(var(--two)*var(--t4-face,1)));--t4-marked:1.3;padding-top:1.5rem}
.t4bs-flowers{position:absolute;inset:18% -4% -1.5rem;transform:translateY(108%);transition:transform .55s cubic-bezier(.6,0,.8,.3);pointer-events:none}
.t4bs-flowers[data-on]{transform:none;transition:transform 1s .18s cubic-bezier(.16,1,.3,1)}
.t4bs-flowers img{filter:drop-shadow(0 1.5rem 1.5rem rgb(0 0 0/.18))}
.t4bs-ribbon{position:relative;z-index:2;background:${SATIN};color:var(--bk-on-primary);display:flex;justify-content:safe center;overflow-x:auto;scrollbar-width:none;padding-inline:.5rem}
.t4bs-ribbon::-webkit-scrollbar{display:none}
.t4bs-ribbon button{position:relative;flex:none;min-height:3.75rem;padding-inline:1.05rem;font-family:var(--bk-font-display);font-weight:600;font-size:1.2rem;line-height:1.6}
.t4bs-ribbon button::after{content:"";position:absolute;inset-inline:1.05rem;bottom:.85rem;height:2px;background:currentColor;transform:scaleX(0);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.t4bs-ribbon button[aria-pressed=true]::after{transform:none}
.t4bs-ribbon button:focus-visible{outline:2px solid currentColor;outline-offset:-.6rem}
.t4bs-under{position:relative;padding:1.35rem 1rem 1.75rem;min-height:9.75rem}
.t4bs-line{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;font-size:1.0625rem;line-height:1.7}
.t4bs-line p{flex:1 1 11rem}
.t4bs-line a{flex:none;display:inline-flex;align-items:center;min-height:2.75rem;font-weight:700;text-decoration:underline;text-underline-offset:.4em;text-decoration-thickness:1px}
.t4bs-gifts{display:flex;gap:.6rem;overflow-x:auto;scrollbar-width:none;margin:.7rem -1rem 0;padding-inline:1rem}
.t4bs-gifts::-webkit-scrollbar{display:none}
.t4bs-gifts a{flex:none;display:flex;align-items:center;gap:.7rem;background:var(--bk-surface-alt);color:var(--bk-ink);padding-inline-end:1rem;min-width:13.5rem;animation:t4bs-gift .6s cubic-bezier(.2,.8,.2,1) backwards}
.t4bs-gifts li:nth-child(2) a{animation-delay:.06s}
.t4bs-gifts li:nth-child(n+3) a{animation-delay:.12s}
.t4bs-thumb{position:relative;width:4rem;height:5rem;flex:none;overflow:hidden}
.t4bs-thumb:has([data-name-letter]){background:var(--bk-accent)}
.t4bs-thumb+span>b{display:block;font-weight:600;line-height:1.5}
.t4bs-gifts [data-t4-price]{color:var(--bk-primary-text);font-weight:700;font-size:.95rem}
.t4bs-gifts small{font-size:.75em;font-weight:500}
.t4bs-gifts s{font-size:.8em;margin-inline-start:.4rem}
@keyframes t4bs-word{from{opacity:0;transform:translateY(18%)}}
@keyframes t4bs-gift{from{opacity:0;transform:translateX(-1.5rem)}}
@media (min-width:900px){.t4bs-stage{--h:clamp(24rem,calc(100svh - 17rem),58rem)}.t4bs-ribbon button{font-size:1.5rem;padding-inline:2rem;min-height:4.25rem}.t4bs-ribbon button::after{inset-inline:2rem}.t4bs-under{display:flex;align-items:center;justify-content:space-between;gap:3rem;max-width:76rem;margin-inline:auto;padding:1.75rem 2rem;min-height:9rem}.t4bs-line{font-size:1.2rem;flex-flow:column;align-items:flex-start;gap:.25rem}.t4bs-line p{flex:none}.t4bs-gifts{margin:0;padding:0}}
@media (min-width:900px) and (orientation:landscape){.t4bs-stage{--pad:max(2.5rem,calc((100vw - 84rem)/2));--room:calc(71vw - min(29vw,var(--h)*.42) - var(--pad) - 1.5rem)}.t4bs-word{font-size:min(21vw,var(--room)/(var(--len)*var(--t4-face,1)),25rem,46svh);top:50%;translate:0 -54%;text-align:var(--t4-side,start);padding-inline:var(--pad)}.t4bs-word[data-sentence]{inset-inline-end:auto;width:calc(var(--room) + var(--pad)*2);padding-top:0}.t4bs-flowers{inset:2% auto -3rem;inset-inline-end:0;width:58%}}
@media (prefers-reduced-motion:reduce){.t4bs,.t4bs-flowers,.t4bs-flowers[data-on],.t4bs-ribbon button::after{transition:none}.t4bs-word,.t4bs-gifts a{animation:none}}
`;
