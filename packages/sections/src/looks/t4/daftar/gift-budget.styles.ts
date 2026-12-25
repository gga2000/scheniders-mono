import { titleSize } from "../shell/title-size";

// The paper goes a little into the shade towards its foot, where the names and
// prices under the gifts are written small and white.
export const GIFT_BUDGET_CSS = `
.t4gb{position:relative;isolation:isolate;overflow:hidden;background:#de2d0b;color:white;padding:clamp(2.75rem,8svh,4.5rem) 1.1rem 2.5rem;min-height:calc(100svh - 4rem);display:grid;grid-template-columns:minmax(0,1fr);align-content:center}
.t4gb-paper{position:absolute;inset:0;z-index:-1}
.t4gb-paper::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 30%,rgb(0 0 0/.25) 58%)}
.t4gb-wide{display:none}
.t4gb-in{width:100%;max-width:max(88rem,78vw);margin-inline:auto}
.t4gb h2{font-family:var(--bk-font-display);font-weight:900;font-size:${titleSize("clamp(2.4rem,11vw,4rem)", "91vw")};line-height:1.25}
.t4gb-sum{display:block;font-family:var(--bk-font-display);font-weight:900;font-size:min(8rem,calc(150vw/(var(--chars) + 1)));line-height:1.15;white-space:nowrap}
.t4gb-sum small{font-size:.26em;font-weight:700}
.t4gb input{appearance:none;-webkit-appearance:none;display:block;width:100%;height:3rem;margin:.25rem 0 .75rem;background:none;cursor:grab;touch-action:pan-y}
.t4gb input::-webkit-slider-runnable-track{height:.5rem;border-radius:9rem;background:color-mix(in srgb,white 38%,transparent)}
.t4gb input::-moz-range-track{height:.5rem;border-radius:9rem;background:color-mix(in srgb,white 38%,transparent)}
.t4gb input::-webkit-slider-thumb{-webkit-appearance:none;width:2.6rem;height:2.6rem;margin-top:-1.05rem;border:0;border-radius:50%;background:var(--bk-primary);box-shadow:0 .4rem 1rem rgb(0 0 0/.32)}
.t4gb input::-moz-range-thumb{width:2.6rem;height:2.6rem;border:0;border-radius:50%;background:var(--bk-primary);box-shadow:0 .4rem 1rem rgb(0 0 0/.32)}
.t4gb-set{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.65rem;align-items:start;min-height:calc(41vw + 5rem)}
.t4gb-set li{transform-origin:50% 100%;animation:t4gb-in .5s cubic-bezier(.2,.9,.25,1.12) both;animation-delay:calc(var(--i)*70ms)}
.t4gb-set li:nth-child(1){--r:-1.6deg}
.t4gb-set li:nth-child(2){--r:1.1deg}
.t4gb-set li:nth-child(3){--r:-1deg}
.t4gb-set a{display:block}
.t4gb-shot{position:relative;display:block;aspect-ratio:3/4;border-radius:.9rem;overflow:hidden;box-shadow:0 1.1rem 1.6rem -.7rem rgb(0 0 0/.5);background:color-mix(in srgb,white 20%,transparent)}
.t4gb-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:.65rem;font-weight:500;font-size:.9375rem;line-height:1.45}
.t4gb-set [data-t4-price]{font-family:var(--bk-font-display);font-weight:900;font-size:1.2rem;line-height:1.5}
.t4gb-set small{font-size:.6em}
.t4gb-set s{display:none}
.t4gb-do{display:grid;gap:.35rem;margin-top:1.1rem}
.t4gb-go{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:3.75rem;padding-inline:1.5rem;border-radius:9rem;background:var(--bk-primary);color:var(--bk-on-primary);font-weight:800;font-size:1.0625rem}
.t4gb-go bdi{font-family:var(--bk-font-display);font-weight:900;font-size:1.3rem;white-space:nowrap}
.t4gb-next{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;min-height:3rem;font-weight:700}
@keyframes t4gb-in{from{transform:perspective(60rem) rotateX(-88deg)}to{transform:perspective(60rem) rotate(var(--r,0deg))}}
@media (min-width:900px){
.t4gb{min-height:calc(100svh - 5rem);padding:3rem 2.5rem}
.t4gb-tall{display:none}
.t4gb-wide{display:block}
.t4gb-in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);grid-template-areas:"say set" "do set";column-gap:clamp(3rem,6vw,6rem);align-items:end}
.t4gb-say{grid-area:say}
.t4gb-do{grid-area:do;align-self:start;justify-items:start;margin-top:1.5rem;max-width:27rem}
.t4gb-go{width:100%}
.t4gb-set{grid-area:set;gap:1.75rem;min-height:0;align-self:center}
.t4gb h2{font-size:${titleSize("clamp(3rem,4.4vw,4.5rem)", "38vw")}}
.t4gb-sum{font-size:min(10rem,calc(68vw/(var(--chars) + 1)))}
.t4gb input{max-width:27rem}
.t4gb-name{font-size:1.0625rem}
.t4gb-set [data-t4-price]{font-size:1.6rem}
}
@media (prefers-reduced-motion:reduce){.t4gb-set li{animation:none;transform:rotate(var(--r,0deg))}}
[data-bk-motion=reduce] .t4gb-set li{animation:none;transform:rotate(var(--r,0deg))}
`;
