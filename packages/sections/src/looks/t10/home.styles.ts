// The home page of the look: the opening show, the band of promises under
// it, the shelves, the wall of tiles and the buyers' words. Laid out by CSS
// alone, so the page is right before any script runs; ./show.motion only
// changes which room is in front.
//
// The show fills the first screen. Its bottle stands between the headline
// and the picker row on any height of phone: the photo is as large as that
// room allows (`--ph`), and where it is narrower than the column, its
// outermost columns are drawn on to both sides (the wings of ./journey.styles).
// The buy bar is drawn in the phone's own pixels, like the bar of a perfume's
// page, and only gets smaller: on a phone narrower than the drawn page its
// price and its button shrink with the column, so the two never meet.

import { EDGES, ROOM_CSS, across } from "./journey.styles";
import { units } from "./unit";

export const SHOW_CSS =
  ROOM_CSS +
  units(`
.rh-show{position:relative;height:100vh;height:100svh;min-height:540u;overflow:hidden;background:var(--fm);color:var(--on);user-select:none;-webkit-user-select:none;container:rh-show/size;--zt:168u;--zb:208u}
.rh-act{position:absolute;inset:0;--zh:calc(100cqh - var(--zt) - var(--zb));--ph:min(901.33u,calc(var(--zh)/var(--span)));--pw:calc(var(--ph)*.5625);--px:calc(50cqw - var(--pw)/2);--py:calc(100cqh - var(--zb) - var(--ends)*var(--ph));${EDGES}}
.rh-act+.rh-act{visibility:hidden}
.rh-sroom{position:absolute;inset:0;overflow:hidden;background:var(--fm)}
.rh-sroom .rh-wallbk,.rh-sroom .rh-floorbk{position:absolute;left:0;right:0}
.rh-sroom .rh-wallbk{top:0;height:calc(var(--py) + var(--ph)*.13);background:${across("--wl", "--wm", "--wr")}}
.rh-sroom .rh-floorbk{top:calc(var(--py) + var(--ph)*.85);bottom:0;background:${across("--fl", "--fm", "--fr")}}
.rh-sroom .rh-cam{transform-origin:50% calc(var(--ends)*100%)}
.rh-show>.rh-sun{z-index:3}
.rh-shead{position:absolute;top:62u;left:14u;right:14u;text-align:center;z-index:4;pointer-events:none}
.rh-hl{font:900 46u/1.16 var(--bk-font-display);letter-spacing:-.012em;margin:0;text-wrap:balance}
.rh-shead .rh-hs{font:600 17u/1.3 var(--bk-font-body);margin-top:8u;opacity:.95}
.rh-act .rh-sticker{--sd:80u;left:338u;top:calc(var(--py) + var(--cap)*var(--ph) + 96u);opacity:var(--so,1);transform:translate(-50%,-50%) rotate(-12deg) scale(var(--sc,1))}
.rh-plain{display:grid;place-content:center;justify-items:center;gap:22u;padding:0 22u;text-align:center}
.rh-plain .rh-shead{position:static}
.rh-sel{position:absolute;left:0;right:0;bottom:140u;display:flex;justify-content:center;align-items:center;gap:6u;z-index:5;padding:0 10u}
.rh-so{position:relative;flex:none;display:inline-flex;align-items:center;width:34u;height:34u;border-radius:50%;overflow:hidden;background:var(--wm);color:var(--rh-ink);font:800 15.5u/1 var(--bk-font-display);white-space:nowrap;text-decoration:none;box-shadow:0 0 0 2u rgba(255,255,255,.75),0 6u 12u rgba(20,10,30,.22)}
.rh-so img{position:absolute;left:-9%;top:50%;width:118%;max-width:none;height:auto;aspect-ratio:9/16;transform:translateY(-50%);display:block}
.rh-so:not(.rh-on)>:not(img){display:none}
.rh-so.rh-on{width:auto;min-width:0;height:48u;border-radius:999px;gap:9u;padding-inline:15u 8u;background:linear-gradient(to left,#f1e3c0 var(--pg,0%),var(--rh-cream) var(--pg,0%));box-shadow:0 10u 22u rgba(20,10,30,.26)}
[data-reads=ltr] .rh-so.rh-on{background:linear-gradient(to right,#f1e3c0 var(--pg,0%),var(--rh-cream) var(--pg,0%))}
.rh-so.rh-on img{display:none}
.rh-so>span{overflow:hidden;text-overflow:ellipsis}
.rh-so small{flex:none;font:700 11u/1 var(--bk-font-display);background:var(--rh-ink);color:#fff;border-radius:999px;padding:6u 8u 7u}
.rh-so i{flex:none;display:grid;place-items:center;width:32u;height:32u;border-radius:50%;background:var(--rh-ink);color:#fff}
.rh-so i svg{width:16u;height:16u}
[data-reads=ltr] :is(.rh-so i,.rh-buy,.rh-go) svg{transform:scaleX(-1)}
.rh-dk{position:absolute;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));margin:0 auto;max-width:366px;z-index:6;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px;padding-inline-start:min(20px,20u);border-radius:30px;background:var(--rh-ink);color:#fff;text-decoration:none;box-shadow:0 16px 34px rgba(10,5,20,.42)}
.rh-dk[hidden]{display:none}
.rh-pr{min-width:0}
.rh-nm{display:flex;align-items:center;gap:8px;white-space:nowrap}
.rh-nm b{font:600 13px/1.5 var(--bk-font-body);opacity:.82;overflow:hidden;text-overflow:ellipsis}
.rh-nm s{flex:none;font:700 12.5px/1.5 var(--bk-font-display);opacity:.55}
.rh-nm i{flex:none;font:800 11px/1 var(--bk-font-display);font-style:normal;color:var(--rh-on-buy);background:var(--rh-buy);border-radius:999px;padding:4px 8px 5px}
.rh-nowp{display:block;font:900 min(24px,24u)/1.25 var(--bk-font-display);white-space:nowrap}
.rh-nowp small{font:700 13px/1 var(--bk-font-display);opacity:.85;margin-inline-start:4px}
.rh-buy{flex:none;display:inline-flex;align-items:center;gap:8px;height:min(62px,62u);padding:0 min(20px,20u);border-radius:21px;background:var(--rh-buy);color:var(--rh-on-buy);font:900 min(19px,19u)/1 var(--bk-font-display);white-space:nowrap}
.rh-buy svg{width:18px;height:18px}
.rh-mq{display:flex;align-items:center;height:52u;overflow:hidden;background:var(--rh-ink);color:#fff;direction:ltr}
.rh-mq>div{flex:none;display:flex;gap:26u;padding-inline-start:26u;white-space:nowrap;will-change:transform;animation:rh-mq calc(var(--n)*5.6s) linear infinite}
.rh-mq span{display:inline-flex;align-items:center;gap:9u;font:700 13.5u/1 var(--bk-font-display)}
.rh-mq svg{flex:none;color:var(--rh-buy);width:19u;height:19u}
@keyframes rh-mq{to{transform:translate3d(-100%,0,0)}}
@container rh-show (min-aspect-ratio:390/700){
.rh-show{--zt:150u;--zb:196u}
.rh-shead{top:58u}
.rh-hl{font-size:40u}
.rh-shead .rh-hs{font-size:15u;margin-top:5u}
.rh-sel{bottom:132u}
}
@container rh-show (min-aspect-ratio:390/600){
.rh-show{--zt:124u}
.rh-shead .rh-hs{display:none}
}
@media (prefers-reduced-motion:reduce){.rh-mq{overflow-x:auto}.rh-mq>div{animation:none}.rh-mq>div+div{display:none}}
`);

export const CARDS_CSS = units(`
.rh-sec{background:var(--bk-surface,#f6eedf);color:var(--rh-ink);padding:30u 0 6u}
.rh-sec:has(.rh-nc){padding-top:22u}
.rh-sec-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12u;padding:0 18u}
.rh-sec h2{font:900 36u/1.2 var(--bk-font-display);letter-spacing:-.012em;white-space:pre-line}
.rh-sec-top>span,.rh-sec-top>a{flex:none;font:600 13u/1 var(--bk-font-body);opacity:.6;padding-bottom:9u;color:inherit}
.rh-shelf{display:flex;gap:10u;padding:16u 12u 10u;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}
.rh-shelf::-webkit-scrollbar{display:none}
.rh-card{position:relative;flex:none;display:block;overflow:hidden;border-radius:30u;background:var(--wm);color:#fff;text-decoration:none;scroll-snap-align:center}
.rh-card>img{position:absolute;max-width:none;height:auto;aspect-ratio:9/16;display:block}
.rh-card>img.rh-fill{inset:0;width:100%;height:100%;aspect-ratio:auto;object-fit:cover}
.rh-bc{width:252u;height:396u}
.rh-nc{width:308u;height:430u}
.rh-rk{position:absolute;top:2u;inset-inline-start:18u;font:900 132u/1 var(--bk-font-display);color:var(--rh-cream);letter-spacing:-.04em;text-shadow:0 10u 26u rgba(20,10,30,.22)}
.rh-off{position:absolute;top:18u;inset-inline-end:16u;height:30u;padding:0 11u;display:inline-flex;align-items:center;gap:4u;border-radius:999px;background:var(--rh-buy);color:var(--rh-on-buy);font:900 12.5u/1 var(--bk-font-display)}
.rh-cap{position:absolute;left:8u;right:8u;bottom:8u;display:flex;align-items:center;justify-content:space-between;gap:6u;padding:10u 13u 11u;border-radius:19u;background:var(--rh-ink);color:#fff}
.rh-cap b{font:800 13.5u/1.25 var(--bk-font-display);overflow-wrap:anywhere}
.rh-p{font:900 14u/1 var(--bk-font-display);color:var(--rh-buy)}
.rh-pp{display:flex;align-items:baseline;gap:8u}
.rh-cap s{font:700 12u/1 var(--bk-font-display);opacity:.5}
.rh-cap em{display:block;font:500 12u/1.3 var(--bk-font-body);font-style:normal;opacity:.75}
:is(.rh-tall,.rh-bc,.rh-nc) .rh-cap{flex-direction:column;align-items:flex-start;gap:7u;border-radius:21u;padding:12u 14u 13u}
:is(.rh-tall,.rh-bc,.rh-nc) .rh-cap b{font-size:17u}
:is(.rh-tall,.rh-bc,.rh-nc) .rh-p{font-size:18u}
.rh-nc .rh-cap{flex-direction:row;align-items:center;justify-content:space-between}
.rh-nc .rh-cap>span:first-child{display:grid;gap:5u;min-width:0}
.rh-go{flex:none;width:44u;height:44u;border-radius:50%;background:var(--rh-buy);color:var(--rh-on-buy);display:grid;place-items:center}
.rh-go svg{width:20u;height:20u}
.rh-flag{position:absolute;top:12u;inset-inline-start:12u;height:30u;padding:0 12u;display:inline-flex;align-items:center;border-radius:999px;background:var(--rh-cream);color:var(--rh-ink);font:800 12u/1 var(--bk-font-display)}
.rh-flag[data-new]{background:var(--rh-buy);color:var(--rh-on-buy)}
.rh-wall{background:var(--bk-surface,#f6eedf);color:var(--rh-ink);padding:26u 12u 6u}
.rh-wall .rh-sec-top{padding:0 6u}
.rh-wall h2{font:900 36u/1.2 var(--bk-font-display);letter-spacing:-.012em}
.rh-filters{display:flex;gap:8u;padding:14u 6u 16u;overflow-x:auto;scrollbar-width:none}
.rh-filters::-webkit-scrollbar{display:none}
.rh-f{flex:none;height:38u;padding:0 15u;display:inline-flex;align-items:center;gap:4u;border:0;border-radius:999px;background:var(--rh-card);color:inherit;font:700 13u/1 var(--bk-font-display);box-shadow:inset 0 0 0 1.5u var(--rh-line);cursor:pointer}
.rh-f[aria-pressed=true]{background:var(--rh-ink);color:#fff;box-shadow:none}
.rh-grid{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:244u;gap:8u}
.rh-tile{position:relative;display:block;overflow:hidden;border-radius:26u;background:var(--wm);color:#fff;text-decoration:none}
.rh-tile>img{position:absolute;max-width:none;height:auto;aspect-ratio:9/16;display:block}
.rh-tile>img.rh-fill{inset:0;width:100%;height:100%;aspect-ratio:auto;object-fit:cover}
.rh-tall{grid-row:span 2}
.rh-wide{grid-column:span 2}
.rh-words{background:var(--bk-surface,#f6eedf);color:var(--rh-ink);padding:34u 0 20u}
.rh-words .rh-hd{display:flex;align-items:flex-end;justify-content:space-between;gap:10u;padding:0 18u}
.rh-words h2{font:900 36u/1.2 var(--bk-font-display);letter-spacing:-.012em;white-space:pre-line}
.rh-words .rh-rate .rh-stars{color:#e0a100}
`);
