import { titleLines, titleSize } from "../shell/title-size";

// Everything on the stage is placed in centimetres: --s is how many pixels
// one of them takes, so the wall, the pieces and the tape share one scale.
export const ROOM_FIT_CSS = `
.t4rf{background:var(--bk-surface);color:var(--bk-ink);padding-top:4.5rem;--paint:var(--bk-accent);--mark:var(--bk-words-on-accent)}
.t4rf[data-paint=dark]{--paint:var(--bk-secondary);--mark:var(--bk-words-on-secondary)}
.t4rf[data-paint=light]{--paint:color-mix(in srgb,var(--bk-light) 45%,white);--mark:var(--bk-dark)}
.t4rf h2{font-family:var(--bk-font-display);font-weight:700;font-size:${titleSize("clamp(3.2rem,15.5vw,7rem)", "91vw")};line-height:${titleLines(1.12)};padding:0 1rem 1.5rem;text-wrap:balance}
.t4rf-stage{position:relative;height:min(24rem,56svh);container-type:size;overflow:hidden}
.t4rf-room{position:absolute;inset:0;--s:min(100cqw/(var(--wall) + 70),84cqh/(var(--tall) + 15));--half:calc(var(--wall)*var(--s)/2);--floor:15cqh;--top:calc(100% - var(--floor) - var(--tall)*var(--s));background:color-mix(in srgb,var(--paint) 55%,white)}
.t4rf-room::before{content:"";position:absolute;inset:0;background:color-mix(in srgb,var(--paint) 84%,black);clip-path:polygon(0 0,calc(50% - var(--half)) var(--top),calc(50% - var(--half)) calc(100% - var(--floor)),0 100%,0 100%,100% 100%,calc(50% + var(--half)) calc(100% - var(--floor)),calc(50% + var(--half)) var(--top),100% 0,100% 100%,0 100%)}
.t4rf-room::after{content:"";position:absolute;inset:0;background:linear-gradient(color-mix(in srgb,var(--bk-surface-alt) 82%,black),var(--bk-surface-alt)) 0 100%/100% var(--floor) no-repeat;clip-path:polygon(0 100%,calc(50% - var(--half)) calc(100% - var(--floor)),calc(50% + var(--half)) calc(100% - var(--floor)),100% 100%)}
.t4rf-back{position:absolute;left:calc(50% - var(--half));width:calc(var(--half)*2);bottom:var(--floor);height:calc(var(--tall)*var(--s));background:var(--paint);color:var(--mark);transition:background-color .5s}
.t4rf-back i{position:absolute;inset-inline-start:0;bottom:calc(var(--y)*var(--s));padding-inline-start:.9rem;font-style:normal;font-size:.75rem;line-height:1;translate:0 50%;font-variant-numeric:tabular-nums}
.t4rf-back i::before{content:"";position:absolute;inset-inline-start:0;top:50%;width:.6rem;border-top:1px solid currentColor}
.t4rf-piece{position:absolute;z-index:1;inset-inline-start:calc(50% + (var(--x) - var(--wall)/2)*var(--s));bottom:calc(var(--floor) - .35rem);width:calc(var(--w)*var(--s));height:calc(var(--h)*var(--s));background:var(--bk-surface);box-shadow:0 .9rem 1rem -.7rem rgb(0 0 0/.55);transition:inset-inline-start .45s cubic-bezier(.2,.8,.2,1);animation:t4rf-in .5s cubic-bezier(.2,.8,.2,1)}
/* the piece's true outline in paper tape, its photo cut to it: a photo's
   subject stands a little below the middle */
.t4rf-photo{position:absolute;inset:0;overflow:hidden}
.t4rf-photo img{object-position:50% 68%;transform:scale(1.18);transform-origin:50% 70%}
.t4rf-photo::after{content:"";position:absolute;inset:0;border:.2rem solid color-mix(in srgb,var(--bk-light) 40%,white)}
.t4rf-piece>span{position:absolute;inset-inline:0;bottom:calc(100% + .35rem);text-align:center;color:var(--mark);font-size:.875rem;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}
.t4rf-over .t4rf-photo::after{border-color:var(--bk-danger)}
.t4rf-tape{position:absolute;z-index:2;left:calc(50% - var(--half));width:calc(var(--half)*2);bottom:calc(var(--floor) - 2.35rem);height:1.7rem;color:var(--bk-dark);background:repeating-linear-gradient(90deg,currentColor 0 1px,transparent 1px calc(50*var(--s))) 0 0/100% 100%,repeating-linear-gradient(90deg,currentColor 0 1px,transparent 1px calc(10*var(--s))) 0 0/100% 38% no-repeat,color-mix(in srgb,var(--bk-light) 30%,white);box-shadow:0 .3rem .5rem -.2rem rgb(0 0 0/.4)}
.t4rf-tape bdi{position:absolute;inset-inline-end:0;inset-block:0;display:grid;place-items:center;padding-inline:.6rem;background:var(--bk-primary);color:var(--bk-on-primary);font-size:.8125rem;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.t4rf-panel{display:grid;gap:1.5rem;padding:1.75rem 1rem 3.5rem}
.t4rf-verdict{font-family:var(--bk-font-display);font-weight:600;font-size:clamp(1.9rem,8.4vw,2.8rem);line-height:1.3;font-variant-numeric:tabular-nums}
.t4rf-verdict[data-over]{color:var(--bk-danger)}
.t4rf-slide{display:grid;grid-template-columns:1fr auto;gap:.1rem 1rem;font-weight:500}
.t4rf-slide input{grid-column:1/-1;appearance:none;width:100%;height:2.9rem;background:none;cursor:pointer;touch-action:pan-y}
.t4rf-slide input::-webkit-slider-runnable-track{height:2px;background:var(--bk-ink)}
.t4rf-slide input::-moz-range-track{height:2px;background:var(--bk-ink)}
.t4rf-slide input::-webkit-slider-thumb{appearance:none;width:1.5rem;height:2.5rem;margin-top:-1.25rem;border:0;border-radius:0;background:var(--bk-primary-display)}
.t4rf-slide input::-moz-range-thumb{width:1.5rem;height:2.5rem;border:0;border-radius:0;background:var(--bk-primary-display)}
.t4rf-paints{display:flex;gap:.25rem;margin-inline-start:-.35rem;margin-top:-.75rem}
.t4rf-paints button{position:relative;width:2.75rem;height:2.75rem}
.t4rf-paints button::before{content:"";position:absolute;inset:.35rem;background:var(--c);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--bk-ink) 25%,transparent)}
.t4rf-paints button[aria-pressed=true]::after{content:"";position:absolute;inset-inline:.35rem;bottom:-.05rem;height:3px;background:var(--bk-ink)}
.t4rf-paints [data-swatch=accent]{--c:var(--bk-accent)}
.t4rf-paints [data-swatch=dark]{--c:var(--bk-secondary)}
.t4rf-paints [data-swatch=light]{--c:color-mix(in srgb,var(--bk-light) 45%,white)}
.t4rf-picks{display:flex;gap:.75rem;overflow-x:auto;margin-inline:-1rem;padding-inline:1rem;scroll-padding-inline:1rem;scroll-snap-type:x proximity;scrollbar-width:none}
.t4rf-picks::-webkit-scrollbar{display:none}
.t4rf-picks li{flex:0 0 7rem;scroll-snap-align:start;display:flex;flex-direction:column}
.t4rf-picks button{display:grid;gap:.5rem;text-align:var(--t4-side,start);font-weight:500;font-size:.9375rem;line-height:1.5}
.t4rf-thumb{position:relative;aspect-ratio:1;overflow:hidden;background:var(--bk-surface-alt)}
.t4rf-thumb>:last-child{position:absolute;inset-inline-end:0;bottom:0;display:grid;place-items:center;width:1.9rem;height:1.9rem;background:var(--bk-surface);color:var(--bk-ink)}
.t4rf-picks [data-on] .t4rf-thumb>:last-child{background:var(--bk-primary);color:var(--bk-on-primary)}
.t4rf-picks a{display:inline-flex;align-items:center;min-height:2.75rem;margin-top:auto;color:var(--bk-ink-soft);font-size:.9375rem;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.35em}
.t4rf-picks small{font-size:.75em}
@keyframes t4rf-in{from{opacity:0;transform:translateY(-1.5rem)}}
@media (min-width:900px){
/* the room and its controls side by side, every piece on one row under
   them, all of it inside one screen */
.t4rf{display:grid;grid-template-columns:minmax(24rem,1fr) 2fr;grid-template-rows:1fr repeat(4,auto);padding-top:0}
.t4rf h2{padding:3.5rem 2.5rem 1rem;font-size:${titleSize("clamp(3.4rem,6.4vw,7rem)", "27vw")}}
.t4rf-stage{grid-column:2;grid-row:1/span 4;height:clamp(28rem,100svh - 21rem,46rem)}
.t4rf-panel{display:contents}
.t4rf-verdict,.t4rf-slide,.t4rf-paints{margin-inline:2.5rem}
.t4rf-verdict{font-size:clamp(1.5rem,2.3vw,2.4rem)}
.t4rf-slide{margin-block:1rem}
.t4rf-paints{margin-block:0 1.5rem;margin-inline-start:2.15rem}
.t4rf-picks{grid-column:1/-1;margin:0;padding:1.5rem 2.5rem 2rem;scroll-padding-inline:2.5rem}
.t4rf-picks li{flex:1 1 8.5rem;max-width:14rem}
.t4rf-picks a{margin-top:0}
.t4rf-thumb{aspect-ratio:4/3}
.t4rf-tape{height:2.1rem;bottom:calc(var(--floor) - 3rem)}
.t4rf-piece>span{font-size:1.0625rem}
}
@media (prefers-reduced-motion:reduce){.t4rf-piece,.t4rf-back{transition:none;animation:none}}
[data-bk-motion=reduce] .t4rf-piece{animation:none}
`;
