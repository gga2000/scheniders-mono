// The tray's own CSS. Colours come from the brand kit, so the tray follows a
// merchant's colours; gold (the primary) is only on the loupe's rim and the
// button, the two things a hand touches.

import { WELL_CSS } from "./well";

// A faint grain, so the wide flat parts read as cloth and not as plastic.
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .62 0 0 0 0 .7 0 0 0 0 1 0 0 0 .13 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E\")";

export const TRAY_CSS = `${WELL_CSS}
.lz-tray{position:relative;padding:var(--lz-gap);border-radius:12px;background:${GRAIN},color-mix(in srgb,var(--bk-surface-alt,#0f2259) 91%,#7f9cff);box-shadow:inset 0 1px 0 rgb(190 205 255/.34),inset 0 0 0 1px rgb(170 190 255/.1),0 2px 3px rgb(1 4 20/.5),0 26px 50px -18px rgb(0 2 16/.85);--lz-gap:9px}
.lz-tray-grid{position:relative;display:grid;gap:calc(var(--lz-gap)*var(--k,1));grid-template-areas:var(--lz-areas);grid-auto-columns:minmax(0,1fr);grid-auto-rows:minmax(0,1fr);aspect-ratio:var(--lz-ratio)}
.lz-tray .lz-well{border-radius:calc(4px*var(--k,1));box-shadow:0 calc(1px*var(--k,1)) 0 rgb(180 198 255/.24)}
.lz-place:focus-visible{outline:2px solid var(--bk-primary,#ecc873);outline-offset:2px;z-index:3}
.lz-place img{transition:transform .7s cubic-bezier(.2,.7,.2,1)}
.lz-loupe{position:absolute;left:0;top:0;z-index:5;width:7.75rem;height:7.75rem;margin:-3.875rem 0 0 -3.875rem;border-radius:50%;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;will-change:transform;box-shadow:0 16px 26px -4px rgb(0 1 14/.8),0 5px 8px rgb(0 1 14/.55);animation:lz-loupe-in .5s ease-out both}
.lz-loupe:active{cursor:grabbing}
.lz-loupe-glass{position:absolute;inset:0;overflow:hidden;border-radius:50%;background:var(--bk-surface,#07133a)}
.lz-loupe-copy{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;pointer-events:none}
.lz-loupe-rim{position:absolute;inset:0;border-radius:50%;pointer-events:none;border:4px solid var(--bk-primary,#ecc873);border-color:color-mix(in srgb,var(--bk-primary,#ecc873) 72%,#fff8dc) var(--bk-primary,#ecc873) color-mix(in srgb,var(--bk-primary,#ecc873) 58%,#3a2604) color-mix(in srgb,var(--bk-primary,#ecc873) 82%,#6b4a10);box-shadow:inset 0 0 0 1px rgb(40 24 0/.55),inset 0 6px 16px rgb(1 4 20/.55),inset 0 -8px 18px rgb(190 208 255/.13),0 0 0 1px rgb(40 24 0/.5)}
.lz-loupe-rim::after{content:"";position:absolute;inset:3px;border-radius:50%;background:radial-gradient(60% 38% at 34% 14%,rgb(235 241 255/.26),transparent 70%)}
.lz-readout>*{animation:lz-readout .38s cubic-bezier(.2,.7,.2,1) both}
@keyframes lz-loupe-in{from{opacity:0}}
@keyframes lz-readout{from{opacity:0;transform:translateY(5px)}}
@media (min-width:768px){
.lz-tray{container-type:inline-size;padding:14px;--lz-gap:13px}
.lz-tray-grid{grid-template-areas:var(--lz-areas-wide);aspect-ratio:var(--lz-ratio-wide)}
.lz-loupe{--d:clamp(8.5rem,20cqi,18rem);width:var(--d);height:var(--d);margin:calc(var(--d)/-2) 0 0 calc(var(--d)/-2)}
.lz-loupe-rim{border-width:5px}
}
/* A big screen: the tray grows as far as the window's height keeps the button
   on the first screen, and the words around it grow with it. */
.lz-wide{max-width:min(var(--look-room,72rem),max(72rem,calc((100svh - 22rem)*2.33)))}
@media (min-width:1600px) and (min-height:831px){
.lz-in{container-type:inline-size}
.lz-head h1{font-size:max(3.25rem,4.51cqi)}
.lz-head p,.lz-in [data-readout]>a{font-size:max(1rem,1.39cqi)}
.lz-in [data-readout]>a{min-height:max(3rem,4.17cqi);padding-inline:max(2rem,2.78cqi)}
.lz-in .lz-readout>:first-child{font-size:max(1.5rem,2.08cqi)}
.lz-in .lz-readout>:last-child{font-size:max(1.125rem,1.56cqi)}
}
/* A short laptop window: the piece's name, price and button stand beside the
   title, and the tray takes the height that is left, so all of it is seen. */
@media (min-width:1024px) and (max-height:830px){
.lz-in{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;column-gap:3rem;max-width:min(var(--look-room,72rem),max(52rem,calc((100svh - 15.5rem)*2.4)))}
.lz-in>*{grid-column:1/-1;margin-block:0}
.lz-in>.lz-head{grid-area:1/1;margin-block:0 1.25rem}
.lz-in>.lz-tray{grid-row:2}
.lz-in>[data-readout]{grid-area:1/2;justify-content:flex-end;gap:1.75rem;min-height:0;margin-block:0 1.25rem}
.lz-in .lz-readout{display:block}
.lz-in .lz-readout>*{margin:0;line-height:1.5}
.lz-in .lz-readout>:first-child{font-size:1.25rem;-webkit-line-clamp:1}
.lz-in .lz-readout>:last-child{font-size:1rem}
.lz-head h1{font-size:2.75rem}
.lz-head [data-i18n-field=hint_i18n]{display:none}
}
@media (prefers-reduced-motion:reduce){.lz-loupe,.lz-readout>*{animation:none}.lz-place img{transition:none}}
[data-bk-motion="reduce"] :is(.lz-loupe,.lz-readout>*){animation:none}
`;
