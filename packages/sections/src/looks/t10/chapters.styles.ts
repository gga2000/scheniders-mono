// The chapters under the pinned room: sheets of the same room that slide up
// over each other. How long the scent stays, a day with it, what people say,
// the box, the buyers' own words and the price. ./motion plays them.

import { units } from "./unit";

export const CHAPTERS_CSS = units(`
.rh-trail{isolation:isolate}
.rh-tph{position:relative;height:724u;overflow:hidden}
.rh-tph img{position:absolute;left:0;top:34u;width:100%;height:auto;aspect-ratio:9/16;will-change:transform;-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 8%,#000 100%);mask-image:linear-gradient(180deg,transparent 0,#000 8%,#000 100%)}
.rh-chd{position:absolute;top:36u;left:22u;right:22u;z-index:2}
.rh-ch h2,.rh-closing,.rh-sum-b,.rh-c h3{white-space:pre-line}
.rh-inks{position:relative;margin-top:-56u;background:var(--rh-ink);color:#fff;border-radius:34u 34u 0 0;padding:28u 20u 70u;z-index:3}
.rh-mt{display:grid;grid-template-columns:auto 1fr auto;align-items:center;row-gap:16u;column-gap:16u}
.rh-mt b{font:800 20u/1 var(--bk-font-display)}
.rh-discs{display:flex;gap:8u}
.rh-discs i{display:block;width:21u;height:21u;border-radius:50%;box-shadow:inset 0 0 0 2u rgba(255,255,255,.34)}
.rh-discs i[data-on]::after{content:"";display:block;width:100%;height:100%;border-radius:50%;background:var(--rh-cream)}
.rh-live .rh-mt:not(.rh-in) .rh-discs i::after{transform:scale(0)}
.rh-live .rh-mt.rh-in .rh-discs i::after{animation:rh-fill .12s cubic-bezier(.34,1.56,.64,1) calc(var(--k)*86ms) both}
@keyframes rh-fill{from{transform:scale(0)}to{transform:scale(1)}}
.rh-src{grid-row:1/3;grid-column:3;align-self:center;display:inline-flex;min-height:28u;align-items:center;padding:2u 11u;border-radius:999px;box-shadow:inset 0 0 0 1.5u rgba(255,255,255,.4);font:600 11.5u/1.2 var(--bk-font-body);color:rgba(255,255,255,.82)}
.rh-bq{margin-top:26u;padding-top:24u;border-top:1.5u dashed rgba(255,255,255,.22)}
.rh-mt+.rh-mini{margin-top:26u}
.rh-qm{color:var(--rh-gold);margin-bottom:8u}
.rh-qm svg{width:34u;height:26u;display:block}
.rh-bq p{font:800 23u/1.6 var(--bk-font-display);letter-spacing:-.005em;overflow-wrap:anywhere}
.rh-bq .rh-av{background:rgba(255,255,255,.14)}
.rh-bq .rh-stars{color:var(--rh-gold)}
.rh-mini{display:flex;align-items:center;gap:12u;margin-top:18u;background:rgba(255,255,255,.08);border-radius:22u;padding:13u 15u}
.rh-mini p{font:700 15.5u/1.5 var(--bk-font-display);flex:1}
.rh-mini b{font:600 12u/1 var(--bk-font-body);opacity:.7;white-space:nowrap}
.rh-ego{padding-top:46u}
.rh-hd{padding:0 22u}
.rh-ego .rh-hd p{font:500 17u/1.5 var(--bk-font-body);margin-top:5u;opacity:.96}
.rh-eph{position:relative;height:596u;overflow:hidden;margin-top:6u}
.rh-eph img{position:absolute;left:0;top:-66u;width:100%;height:auto;aspect-ratio:9/16;will-change:transform;-webkit-mask-image:linear-gradient(180deg,transparent 13%,#000 21%,#000 88%,transparent 96%);mask-image:linear-gradient(180deg,transparent 13%,#000 21%,#000 88%,transparent 96%)}
.rh-gap{height:22u}
.rh-bub{position:absolute;background:var(--rh-cream);color:var(--rh-ink);font:900 21u/1 var(--bk-font-display);padding:13u 18u 15u;border-radius:24u;box-shadow:0 12u 24u rgba(20,10,30,.3);white-space:nowrap;transform-origin:50% 100%;will-change:transform,opacity;z-index:2}
.rh-bub::after{content:"";position:absolute;bottom:-7u;width:20u;height:20u;background:var(--rh-cream);border-radius:4u;transform:rotate(45deg);z-index:-1}
.rh-eph .rh-bub[data-n="0"]{font-size:32u;padding:16u 22u 20u;border-radius:30u;left:16u;top:22u}
.rh-eph .rh-bub[data-n="0"]::after{right:40u}
.rh-eph .rh-bub[data-n="1"]{right:16u;top:436u}
.rh-eph .rh-bub[data-n="1"]::after{left:34u;top:-7u;bottom:auto}
.rh-eph .rh-bub[data-n="2"]{left:18u;top:510u}
.rh-eph .rh-bub[data-n="2"]::after{right:30u;top:-7u;bottom:auto}
.rh-real{padding:8u 16u 28u;display:grid;gap:10u}
.rh-rlab{font:800 13u/1 var(--bk-font-display);padding:0 6u;opacity:.95}
.rh-closing{padding:14u 22u 84u;text-align:center;font:900 30u/1.35 var(--bk-font-display);letter-spacing:-.01em}
.rh-under{margin-top:-2u}

.rh-day{position:relative;margin-top:-34u;border-radius:34u 34u 0 0;background:var(--rh-ink);height:330vh;height:330lvh}
.rh-dst{position:sticky;top:0;height:100vh;height:100lvh;overflow:hidden;border-radius:34u 34u 0 0;background:linear-gradient(90deg,var(--fl),var(--fm) 50%,var(--fr));color:var(--on)}
.rh-dfilm{position:absolute;left:0;top:0;width:100%;height:694u;overflow:hidden;-webkit-mask-image:linear-gradient(180deg,#000 0,#000 80%,transparent 100%);mask-image:linear-gradient(180deg,#000 0,#000 80%,transparent 100%)}
.rh-dl{position:absolute;inset:0;will-change:transform}
.rh-dl+.rh-dl{opacity:0}
.rh-dl img,.rh-dl video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.rh-dl video{opacity:0;transition:opacity .35s}
.rh-dl video.rh-on{opacity:1}
.rh-dsh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,8,22,.36) 0,rgba(15,8,22,0) 19%);pointer-events:none}
.rh-dtop{position:absolute;top:18u;left:14u;right:14u;display:flex;justify-content:space-between;align-items:center;z-index:5}
.rh-dpill{display:inline-flex;align-items:center;gap:7u;height:34u;padding:0 13u;border-radius:999px;background:rgba(20,14,12,.5);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#fff;font:700 13u/1 var(--bk-font-display)}
.rh-dpill .rh-num{font:800 14u/1 var(--bk-font-display);min-width:36u;text-align:left}
.rh-dcap{position:absolute;left:14u;right:14u;top:calc(100vh - 204u);top:calc(100dvh - 204u);height:100u;z-index:5;pointer-events:none}
.rh-dcap .rh-c:first-child{opacity:1}
.rh-dcap h3{text-shadow:0 2px 20px rgba(24,10,44,.38)}
.rh-dcap .rh-steps{filter:drop-shadow(0 1px 5px rgba(24,10,44,.42))}
.rh-dst .rh-bub{opacity:0;transform:rotate(var(--r,0deg)) scale(0)}
.rh-dst .rh-bub[data-n="0"]{font-size:27u;padding:14u 20u 18u;border-radius:27u;left:14u;top:84u}
.rh-dst .rh-bub[data-n="0"]::after{left:118u}
.rh-dst .rh-bub[data-n="1"]{right:12u;top:150u}
.rh-dst .rh-bub[data-n="1"]::after{right:52u}
.rh-dst .rh-bub[data-n="2"]{right:12u;top:392u}
.rh-dst .rh-bub[data-n="2"]::after{right:36u;top:-7u;bottom:auto}

.rh-boxc{padding-top:46u}
.rh-bph{position:relative;height:546u;overflow:hidden}
.rh-bph img{position:absolute;left:0;top:-147u;width:100%;height:auto;aspect-ratio:9/16;-webkit-mask-image:linear-gradient(180deg,transparent 20%,#000 27%,#000 100%);mask-image:linear-gradient(180deg,transparent 20%,#000 27%,#000 100%)}
.rh-pin{position:absolute;z-index:2;display:flex;flex-direction:column;align-items:center;margin-left:-60u;width:120u}
.rh-pin b{background:var(--rh-cream);color:var(--rh-ink);font:800 13u/1 var(--bk-font-display);padding:8u 13u 9u;border-radius:999px;box-shadow:0 6u 16u rgba(20,10,30,.3);white-space:nowrap}
.rh-pin i{display:block;width:2u;height:var(--h,26u);background:#fff}
.rh-pin u{display:block;width:13u;height:13u;border-radius:50%;background:#fff;box-shadow:0 0 0 3u var(--rh-ink)}
.rh-rows{position:absolute;left:16u;right:16u;bottom:18u;display:grid;gap:8u;z-index:2}
.rh-rw{display:flex;align-items:center;gap:12u;background:var(--rh-cream);color:var(--rh-ink);border-radius:22u;padding:11u 14u;box-shadow:0 10u 22u rgba(20,10,30,.18)}
.rh-rw>i{flex:none;width:42u;height:42u;border-radius:50%;display:grid;place-items:center;background:var(--rh-ink);color:var(--rh-buy)}
.rh-rw svg{width:22u;height:22u}
.rh-rw b{display:block;font:800 14.5u/1.3 var(--bk-font-display)}
.rh-rw span{display:block;font:500 12.5u/1.4 var(--bk-font-body);opacity:.7;margin-top:1u}
.rh-boxq{padding:16u 16u 80u;display:grid;gap:10u}

.rh-revs{padding:46u 0 84u}
.rh-revs .rh-hd{display:flex;align-items:flex-end;justify-content:space-between;gap:10u}


.rh-pricec{height:806u}
.rh-pwall{position:absolute;left:0;right:0;top:0;height:134u}
.rh-shotp{position:absolute;left:0;top:44u;width:100%;aspect-ratio:9/16;-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 9%,#000 90%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,#000 9%,#000 90%,transparent 100%)}
.rh-shotp img{position:absolute;inset:0;width:100%;height:100%}
.rh-phd{position:absolute;top:44u;left:14u;right:14u;text-align:center;z-index:3}
.rh-was{display:inline-block;font:700 19u/1 var(--bk-font-display);opacity:.78;text-decoration:line-through;text-decoration-thickness:2u;margin-top:10u}
.rh-now{display:flex;align-items:baseline;justify-content:center;gap:8u;margin-top:4u}
.rh-now b{font:900 92u/1 var(--bk-font-display);letter-spacing:-.035em;direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums}
.rh-now span{font:800 22u/1 var(--bk-font-display)}
.rh-pricec .rh-sticker{--sd:92u;font-size:25u;left:calc(var(--sx)*100% + 4u);top:calc(124u + var(--sy)*693.333u);transform:translate(-50%,-50%) rotate(-12deg)}
.rh-pricec .rh-sticker b{font-size:21u}
.rh-live .rh-pricec .rh-sticker:not(.rh-in){opacity:0;transform:translate(-50%,-50%) rotate(-12deg) scale(0)}
.rh-live .rh-pricec .rh-sticker.rh-in{transition:opacity .15s,transform .35s cubic-bezier(.34,1.56,.64,1)}
.rh-pchips{position:absolute;left:8u;right:8u;top:566u;display:flex;justify-content:center;gap:5u;z-index:3}
.rh-pchips span{display:inline-flex;align-items:center;gap:4u;height:34u;padding:0 9u 0 10u;border-radius:999px;background:var(--rh-cream);color:var(--rh-ink);font:800 11.5u/1 var(--bk-font-display);box-shadow:0 8u 18u rgba(20,10,30,.2);white-space:nowrap}
.rh-pchips svg{width:15u;height:15u;color:#0b7a4b}
.rh-pq{position:absolute;left:22u;right:22u;top:616u;text-align:center;z-index:3}
.rh-pq p{font:700 15u/1.6 var(--bk-font-display);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.rh-pq b{display:block;font:600 12u/1 var(--bk-font-body);opacity:.82;margin-top:7u}
.rh-pcta{position:absolute;left:16u;right:16u;top:700u;height:64u;border:0;border-radius:22u;background:var(--rh-buy);color:var(--rh-on-buy);font:900 21u/1 var(--bk-font-display);display:flex;align-items:center;justify-content:center;gap:10u;box-shadow:0 12u 26u rgba(20,10,30,.28);z-index:3;cursor:pointer;text-decoration:none}
.rh-pcta svg{width:22u;height:22u}
[data-reads=ltr] .rh-pcta svg{transform:scaleX(-1)}
.rh-order{position:relative;z-index:4;margin-top:-34u;background:var(--bk-surface,#f6eedf);color:var(--rh-ink);border-radius:34u 34u 0 0;padding:22u 16u 2u;display:flex;align-items:center;justify-content:space-between;gap:12u}
.rh-order h2{font:900 31u/1.2 var(--bk-font-display);letter-spacing:-.012em}
.rh-order p{font:500 14u/1.5 var(--bk-font-body);opacity:.72;margin-top:4u}
.rh-thumb{flex:none;display:block;width:66u;height:74u;border-radius:22u;overflow:hidden;background:var(--wm)}
.rh-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.rh-letter{position:absolute;inset:0;display:grid;place-items:center;font:900 140u/1 var(--bk-font-display);background:var(--wr);color:var(--on)}
.rh-own .rh-pricec{height:444u}
.rh-own .rh-pricec .rh-sticker{left:84%;top:66u}
.rh-own .rh-pchips{top:226u}
.rh-own .rh-pq{top:274u}
.rh-own .rh-pcta{top:350u}
`);
