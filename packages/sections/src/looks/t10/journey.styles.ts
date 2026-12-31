// The pinned room of the scent journey: the first view, the three hours of
// the scent and the summary, all on one screen that stays while the shopper
// scrolls. ./motion moves the camera; what is here is the room at rest, laid
// out by CSS alone, so the page is right before any script runs.
//
// The photo is as large as fits between the name and the buy bar on this
// phone (`--ph`), and never wider than the column. Where it is narrower, its
// outermost columns are drawn on to both sides (the wings), so the wall, the
// floor and the shadows on them run on to the edge of the screen. A wing is
// out of focus, and the photo's own edge melts into it (`--ef`): a petal or
// a shadow the photo cuts through fades there, where it would otherwise run
// on as a stripe. The wings ride in the camera; behind it the wall and the
// floor stand still, and they meet behind the photo.
//
// Three heights of screen: the tall one is the page as it was drawn (844
// high); a browser inside an app shows about 680, where everything sits a
// little closer; under 620 the name takes one line and the hint leaves.

import { units } from "./unit";

const FADE = "linear-gradient(180deg,transparent 0,#000 9%,#000 90%,transparent 100%)";
/** The photo's two edges, melting into the wings as far as the photo is narrower than the column. */
const MELT = "linear-gradient(90deg,transparent 0,#000 var(--ef,0px),#000 calc(100% - var(--ef,0px)),transparent 100%)";
/** For the rule that places a room's photo (`--px`, `--pw`): how far its two edges melt. */
export const EDGES = "--ef:clamp(0px,var(--px),calc(var(--pw)*.08))";
/** A wall or a floor behind the photo: the colour of the photo's left edge up
 *  to where the photo begins (`--px`), of its right edge from where it ends. */
export const across = (l: string, m: string, r: string) =>
  `linear-gradient(90deg,var(${l}) 0,var(${l}) var(--px),var(${m}) 50%,var(${r}) calc(100% - var(--px)),var(${r}) 100%)`;

/** A room's photo and what lies on it, wherever a room stands: the camera
 *  (placed by `--px`, `--py`, `--pw` and `--ph` of the part around it), the
 *  wings, the band of sunlight and the round sticker. */
export const ROOM_CSS = units(`
.rh-cam{position:absolute;left:var(--px);top:var(--py);width:var(--pw);height:var(--ph);transform-origin:0 0;will-change:transform}
.rh-wing{position:absolute;top:0;bottom:0;width:60%;overflow:hidden;-webkit-mask-image:${FADE};mask-image:${FADE}}
.rh-wing::before{content:"";position:absolute;inset:0 -48u;background:var(--edge) no-repeat;background-size:6000% 100%;transform:scaleX(-1);filter:blur(calc(var(--ph)*.028))}
.rh-wing-l{right:90%}
.rh-wing-r{left:90%}
.rh-wing-r::before{background-position:100% 0}
.rh-pic{position:absolute;inset:0;-webkit-mask-image:${FADE},${MELT};mask-image:${FADE},${MELT};-webkit-mask-composite:source-in;mask-composite:intersect}
.rh-pic img{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;max-width:none}
.rh-pic img.rh-l{opacity:0}
.rh-sun{position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:0}
.rh-sticker{--sd:clamp(58u,calc(var(--ph)*.1154),80u);position:absolute;z-index:4;left:calc(var(--px) + var(--sx)*var(--pw));top:calc(var(--py) + var(--sy)*var(--ph));width:var(--sd);height:var(--sd);border-radius:50%;background:var(--rh-buy);color:var(--rh-on-buy);display:grid;place-content:center;text-align:center;transform:translate(-50%,-50%) translateY(var(--dy,0px)) rotate(-12deg) scale(var(--sc,1));box-shadow:0 10u 18u rgba(20,10,30,.3);font-family:var(--bk-font-display);font-size:calc(var(--sd)*.3125)}
.rh-sticker b{font-weight:900;font-size:1em;line-height:1;display:block;direction:ltr}
.rh-sticker i{font-style:normal;font-weight:800;font-size:.5em;line-height:1.15;display:block}
.rh-sticker[data-new] b{font-size:.84em;direction:inherit}
`);

export const JOURNEY_CSS =
  ROOM_CSS +
  units(`
.rh-journey{position:relative;height:460vh;height:460lvh}
.rh-journey[data-rh-still]{height:100vh;height:100svh}
.rh-stage{position:sticky;top:0;height:100vh;height:100lvh;overflow:hidden;background:var(--fm);color:var(--on);user-select:none;-webkit-user-select:none}
.rh-journey[data-rh-still] .rh-stage{height:100%}
.rh-view{position:absolute;inset:0 0 auto;height:100vh;height:100svh;display:flex;flex-direction:column;container:rh-view/size;--pad:68u;--gap:14u;--foot:158u;--hint:42u;--drop:12u;--tmin:.82;--tmax:1}
.rh-top{flex:none;padding:var(--pad) 14u 0;position:relative;z-index:4;pointer-events:none;text-align:center}
.rh-eyebrow{font:700 10.5u/1 var(--bk-font-display);letter-spacing:.22em;text-transform:uppercase;opacity:.92;direction:ltr}
.rh-title{--small:calc(var(--ts)*var(--tmin)*1u);--full:calc(var(--ts)*var(--tmax)*1u);font:900 clamp(var(--small),calc(var(--small) + (100svh - 720u)*var(--ts)*.00145),var(--full))/1.12 var(--bk-font-display);margin:9u 0 0;letter-spacing:-.012em;overflow-wrap:anywhere}
.rh-title span{display:block}
.rh-sum{position:absolute;left:14u;right:14u;top:calc(var(--pad) - 2u);z-index:4;pointer-events:none;text-align:center;opacity:0}
.rh-sum-k{font:700 12.5u/1 var(--bk-font-display);opacity:.9}
.rh-sum-b{font:900 calc(var(--ss)*var(--tmax)*1u)/1.14 var(--bk-font-display);letter-spacing:-.012em;margin-top:7u;overflow-wrap:anywhere}
.rh-sum-l{font:500 17u/1.5 var(--bk-font-body);opacity:.96}
.rh-like{display:inline-flex;align-items:center;gap:6u;min-height:36u;padding:4u 14u;margin-top:10u;border-radius:999px;box-shadow:inset 0 0 0 1.5u currentColor;font:600 13u/1.2 var(--bk-font-body)}
.rh-like b{font:800 13u/1.2 var(--bk-font-display);direction:ltr;unicode-bidi:isolate}
.rh-win{flex:1;min-height:150u;margin:var(--gap) 0 var(--foot);position:relative;container:rh-win/size}
.rh-room{position:absolute;inset:0;--ph:min(693.333u,calc(100cqh/var(--span)));--pw:calc(var(--ph)*.5625);--px:calc(50cqw - var(--pw)/2);--py:calc((100cqh - var(--span)*var(--ph))*.3 - var(--cap)*var(--ph));${EDGES}}
.rh-wallbk,.rh-floorbk{position:absolute;left:0;right:0}
.rh-wallbk{top:-460u;bottom:60cqh;background:${across("--wl", "--wm", "--wr")}}
.rh-floorbk{top:40cqh;bottom:-700u;background:${across("--fl", "--fm", "--fr")}}
.rh-stage[data-rh-full] .rh-wing{display:none}
.rh-tg{position:absolute;transform:translate(-50%,-50%) scale(0);opacity:0;background:var(--rh-cream);color:var(--rh-ink);font:700 13u/1 var(--bk-font-display);padding:8u 12u 9u;border-radius:999px;box-shadow:0 6u 16u rgba(20,10,30,.3);white-space:nowrap;z-index:3;will-change:transform,opacity}
.rh-lnd{opacity:var(--o,1)}
.rh-stage[data-rh-flown] .rh-lnd{visibility:hidden}
.rh-top .rh-lnd{transform:translateY(var(--dy,0px))}
.rh-hint{position:absolute;left:50%;top:calc(var(--py) + var(--ends)*var(--ph) + var(--drop));transform:translateX(-50%) translateY(var(--dy,0px));z-index:5;display:inline-flex;align-items:center;gap:8u;height:var(--hint);padding:0 17u 0 14u;border:0;border-radius:999px;background:var(--rh-cream);color:var(--rh-ink);font:800 15u/1 var(--bk-font-display);box-shadow:0 10u 22u rgba(20,10,30,.26);white-space:nowrap;cursor:pointer}
.rh-hint svg{width:18u;height:18u;animation:rh-nod 1.6s ease-in-out infinite}
.rh-more{opacity:0;visibility:hidden}
@keyframes rh-nod{0%,100%{transform:translateY(-2px)}50%{transform:translateY(3px)}}
.rh-capz{position:absolute;left:14u;right:14u;top:calc(100vh - 204u);top:calc(100dvh - 204u);height:100u;z-index:5;pointer-events:none}
.rh-c{position:absolute;left:0;right:0;bottom:0;text-align:center;opacity:0;will-change:transform,opacity}
.rh-steps{display:flex;gap:7u;justify-content:center;margin-bottom:11u}
.rh-steps i{display:block;width:46u;height:5u;border-radius:3u;background:color-mix(in srgb,var(--on) 36%,transparent);position:relative;overflow:hidden}
.rh-steps i b{position:absolute;inset:0;background:var(--on);transform-origin:100% 50%;transform:scaleX(0)}
[data-reads=ltr] .rh-steps i b{transform-origin:0 50%}
.rh-c h3{font:900 38u/1.2 var(--bk-font-display);letter-spacing:-.012em}
.rh-c p{font:500 15.5u/1.5 var(--bk-font-body);margin-top:9u;text-shadow:0 1px 12px rgba(20,10,30,.2)}
@container rh-view (min-aspect-ratio:390/760){
.rh-view{--pad:62u;--gap:8u;--foot:150u;--hint:38u;--drop:8u;--tmin:.76;--tmax:.76}
.rh-eyebrow+.rh-title{margin-top:7u}
.rh-sum-l{font-size:15u}
.rh-like{min-height:30u;margin-top:8u}
}
@container rh-view (min-aspect-ratio:390/620){
.rh-view{--foot:104u;--tmin:.66;--tmax:.66}
.rh-title span{display:inline}
.rh-title span+span::before{content:" "}
.rh-first{display:none}
.rh-c h3{font-size:32u}
.rh-c p{font-size:14.5u;margin-top:6u}
}
.rh-own .rh-room{--ph:min(420u,100cqh,calc((100cqw - 56u)*1.25));--pw:calc(var(--ph)*.8);--py:calc((100cqh - var(--ph))*.4)}
.rh-own .rh-wing,.rh-own .rh-hint{display:none}
.rh-own .rh-pic{-webkit-mask-image:none;mask-image:none;border-radius:30u;overflow:hidden;box-shadow:0 24u 50u rgba(10,5,20,.34)}
.rh-own .rh-pic img{object-fit:cover}
.rh-own .rh-cam{transform:rotate(-2.5deg);transform-origin:50% 50%}
@media (prefers-reduced-motion:reduce){.rh-hint svg{animation:none}}
`);
