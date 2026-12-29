// The thank-you page's parcel: a real box in 3D that shuts its four flaps, is
// taped in red and gets the order number stuck on it, once, as the page opens.
//
// CSS only, so it starts with the first paint and holds nothing back. What the
// styles describe is the closed parcel; the animations only say where each part
// comes from. With motion off (the merchant's brand kit or the shopper's phone)
// the closed parcel is simply there. Decoration: the number is text in the card
// below it, so screen readers skip this whole block.

import type { ReactNode } from "react";

/** The tape roll is a stack of thin discs: enough of them to read as solid from the side. */
const ROLL_LAYERS = [-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10];

/** How the box is seen: turned by these degrees, from an eye this many px in front of its middle and above it. */
export const PARCEL_VIEW = { turnX: -27, turnY: -32, eye: 900, above: 59.4 } as const;

interface ParcelProps {
  orderNumber: string;
  /** Names the box for whoever drives it (./desk-parcel). Without it the box shuts by itself, once. */
  stage?: "open" | "shut";
  /** The number came after the parcel was shut: its label is stuck on at once. */
  typed?: boolean;
  /** What is in the box, in place of the packing paper. Placed from the middle of the box, like its sides. */
  children?: ReactNode;
}

export function Parcel({ orderNumber, stage, typed = false, children }: ParcelProps) {
  return (
    <div className="bk-parcel" aria-hidden="true" data-parcel={stage ?? ""}>
      <style href="bk-parcel" precedence="bk-sections">
        {CSS}
      </style>
      <div className="bk-parcel-shadow" />
      <div className="bk-parcel-view">
        <div className="bk-parcel-box">
          <i className="p-in p-in-bottom" />
          <i className="p-in p-in-back" />
          <i className="p-in p-in-left" />
          {children ?? (
            <>
              <i className="p-paper p-paper-a" />
              <i className="p-paper p-paper-b" />
            </>
          )}
          <i className="p-side p-right" />
          <i className="p-side p-front">
            <svg className="p-marks" viewBox="0 0 40 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 15V5M2.5 8.5 6 5l3.5 3.5M16 15V5M12.5 8.5 16 5l3.5 3.5M3 17.2h16" />
              <path d="M28 3.5h8c0 5-1.2 7.5-4 7.5s-4-2.5-4-7.5ZM32 11v5M29 17h6" />
            </svg>
            {orderNumber && (
              <span className="p-label" style={typed ? { animationDelay: "0s" } : undefined}>
                <span className="p-bars" />
                <bdi>{orderNumber}</bdi>
              </span>
            )}
          </i>
          <i className="p-flap p-flap-left" />
          <i className="p-flap p-flap-right" />
          <i className="p-flap p-flap-back" />
          <i className="p-flap p-flap-front" />
          <i className="p-tape" />
          <i className="p-tape-end">
            <svg viewBox="0 0 22 22" preserveAspectRatio="none">
              <path d="M0 0h22v18l-2.2 3-2.2-3-2.2 3-2.2-3-2.2 3-2.2-3-2.2 3-2.2-3-2.2 3L0 18Z" fill="#c61f33" />
            </svg>
          </i>
          <div className="p-roll">
            <div className="p-roll-turn">
              {ROLL_LAYERS.map((z) => (
                <i key={z} style={{ transform: `translateZ(calc(${z}*var(--u)))` }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* W 150, H 90, D 108: every plane is placed from the middle of the box. The
 * label is as wide as its number, which some shops' faces set 15px wider than
 * others, and stays on the side it is stuck to. The lengths are written in the
 * parcel's own pixels, and `--u` is one of them: a page that draws it larger
 * sets that, so the number on its label stays sharp (a parcel scaled up would
 * show its small drawing stretched). `--lift` keeps the tape and the flaps
 * above each other in a small one too: planes closer than about half a pixel
 * are drawn in the wrong order. */
const CSS = `.bk-parcel{--u:1px}${`
.bk-parcel{--lift:max(1px,.0625rem);--w:150px;--h:90px;--d:108px;--red:#e5243b;--land:cubic-bezier(.22,1,.36,1);--fold:cubic-bezier(.45,.05,.3,1.12);--move:cubic-bezier(.4,0,.2,1);position:relative;height:202px;margin:0 auto;max-width:300px;direction:ltr;contain:layout style;pointer-events:none}
.bk-parcel i,.bk-parcel div{position:absolute;display:block}
.bk-parcel-view{inset:0;perspective:${PARCEL_VIEW.eye}px;perspective-origin:50% 30%;animation:p-fade .32s linear backwards,p-press .3s var(--land) 2.36s}
.bk-parcel-box,.p-roll,.p-roll-turn{transform-style:preserve-3d}
.bk-parcel-box{left:50%;top:120px;width:0;height:0;transform:rotateX(${PARCEL_VIEW.turnX}deg) rotateY(${PARCEL_VIEW.turnY}deg);animation:p-view 2.7s var(--land) backwards}
.bk-parcel-shadow{left:50%;top:146px;width:230px;height:52px;margin-left:-112px;border-radius:50%;background:radial-gradient(closest-side,rgb(60 38 14/.34),rgb(60 38 14/.13) 55%,transparent);animation:p-fade .5s linear backwards}
.p-side,.p-in{left:calc(var(--w)/-2);top:calc(var(--h)/-2);width:var(--w);height:var(--h)}
.p-front{top:calc(var(--h)/-2 - .9px);height:calc(var(--h) + .9px);transform:translateZ(calc(var(--d)/2));background:linear-gradient(#deb07a,#d3a167);transform-origin:50% 100%}
.p-right{left:calc(var(--d)/-2);width:var(--d);transform:rotateY(90deg) translateZ(calc(var(--w)/2));background:linear-gradient(#b98852,#ab7a45)}
.p-in-back{transform:translateZ(calc(var(--d)/-2));background:linear-gradient(#a97a47,#86592c)}
.p-in-left{left:calc(var(--d)/-2);width:var(--d);transform:rotateY(90deg) translateZ(calc(var(--w)/-2));background:linear-gradient(#bb8a54,#93663a)}
.p-in-bottom{top:calc(var(--d)/-2);height:var(--d);transform:rotateX(90deg) translateZ(calc(var(--h)/-2));background:#7a5027}
.p-flap{height:calc(var(--d)/2);top:calc((var(--h) + var(--d))/-2);left:calc(var(--w)/-2);width:var(--w);transform-origin:50% 100%;background:#e9c08b;box-shadow:inset 0 0 0 .5px rgb(122 80 39/.35)}
.p-flap::after{content:"";position:absolute;inset:0;background:#5d3a17;opacity:0;animation:p-shade .42s linear backwards}
.p-flap-left,.p-flap-right{left:calc(var(--d)/-2);width:var(--d);background:#dcae76}
.p-flap-left{transform:translateX(calc(var(--w)/-2)) rotateY(90deg) rotateX(-90deg);animation:p-left .4s var(--fold) .42s backwards}
.p-flap-left::after{animation-delay:.42s}
.p-flap-right{transform:translateX(calc(var(--w)/2)) rotateY(90deg) rotateX(90deg);animation:p-right .4s var(--fold) .52s backwards}
.p-flap-right::after{animation-delay:.52s}
.p-flap-back{transform:translateZ(calc(var(--d)/-2)) translateY(calc(-.8*var(--lift))) rotateX(-90deg);animation:p-back .4s var(--fold) .82s backwards}
.p-flap-back::after{animation-delay:.82s}
.p-flap-front{transform:translateZ(calc(var(--d)/2)) translateY(calc(-.8*var(--lift))) rotateX(90deg);animation:p-front .42s var(--fold) .96s backwards}
.p-flap-front::after{animation-delay:.96s}
.p-paper{left:-52px;top:-74px;width:104px;height:62px;background:linear-gradient(108deg,rgb(120 96 60/.1) 0 17%,transparent 17% 38%,rgb(120 96 60/.08) 38% 55%,transparent 55% 78%,rgb(120 96 60/.1) 78%),linear-gradient(#fffdf8,#efe6d6);transform:translateY(54px);animation:p-paper .5s var(--move) .3s backwards}
.p-paper-a{clip-path:polygon(0 100%,2% 46%,12% 24%,27% 31%,42% 9%,55% 22%,70% 12%,86% 30%,97% 42%,100% 100%)}
.p-paper-b{transform:translateY(54px) rotateY(58deg);clip-path:polygon(0 100%,5% 34%,20% 16%,36% 25%,52% 6%,66% 18%,82% 22%,96% 40%,100% 100%);background:linear-gradient(74deg,rgb(120 96 60/.13) 0 21%,transparent 21% 44%,rgb(120 96 60/.1) 44% 63%,transparent 63%),linear-gradient(#f7f0e4,#ddd1bc);animation-name:p-paper-b}
.p-tape{left:calc(var(--w)/-2);top:-11px;width:var(--w);height:22px;transform:translateY(calc(var(--h)/-2 - 1.8*var(--lift))) rotateX(90deg);transform-origin:0 50%;background:linear-gradient(#f0445a,var(--red) 30%,#db1f36);animation:p-tape .56s var(--move) 1.42s backwards}
.p-tape-end{left:-11px;top:calc(var(--h)/-2 - 1.8*var(--lift));width:22px;height:27px;transform:translateX(calc(var(--w)/2 + .8*var(--lift))) rotateY(90deg);transform-origin:50% 0;animation:p-tape-end .18s var(--land) 1.94s backwards}
.p-tape-end svg{display:block;width:100%;height:100%}
.p-roll{left:0;top:calc(var(--h)/-2 - 1.8*var(--lift));transform:translate3d(calc(var(--w)/2 + 26px),-44px,0);animation:p-roll .96s linear 1.22s both}
.p-roll-turn{animation:p-turn .56s var(--move) 1.42s backwards}
.p-roll i{opacity:0;animation:p-roll-seen .96s linear 1.22s backwards;left:-19px;top:-19px;width:38px;height:38px;border-radius:50%;background:radial-gradient(circle,transparent 0 8.5px,#d8b183 9px 11.5px,#b9142a 12px 13px,var(--red) 13.5px)}
.p-roll i:last-child{background:conic-gradient(from 20deg,rgb(255 255 255/.2),transparent 18% 50%,rgb(255 255 255/.14) 58%,transparent 72%),radial-gradient(circle,transparent 0 8.5px,#ecca9c 9px 11.5px,#c4162d 12px 13px,var(--red) 13.5px);-webkit-mask:radial-gradient(circle,transparent 8.5px,#000 9px);mask:radial-gradient(circle,transparent 8.5px,#000 9px)}
.p-marks{position:absolute;right:9px;bottom:7px;width:40px;color:#7d5227;opacity:.55}
.p-label{position:absolute;left:12px;top:15px;width:max-content;min-width:104px;max-width:126px;padding:7px 7.5px 6px 8px;border-radius:3px;background:#fff;color:#1c1a17;box-shadow:0 1px 1.5px rgb(60 38 14/.35);font:800 14.5px/1 var(--bk-font-body,system-ui),system-ui,sans-serif;letter-spacing:.01em;font-variant-numeric:tabular-nums;text-align:left;white-space:nowrap;transform:rotate(-2.5deg);animation:p-label .3s cubic-bezier(.5,0,.3,1) 2.14s backwards}
.p-label bdi{display:block;max-width:100%;overflow:hidden;text-overflow:clip}
.p-bars{display:block;height:13px;margin-bottom:6px;background:repeating-linear-gradient(90deg,#1c1a17 0 2px,transparent 2px 3px,#1c1a17 3px 4px,transparent 4px 7px,#1c1a17 7px 10px,transparent 10px 11px,#1c1a17 11px 12px,transparent 12px 14px)}
@keyframes p-view{from{transform:translateY(-14px) rotateX(-39deg) rotateY(-50deg)}}
@keyframes p-press{40%{transform:translateY(2.5px)}}
@keyframes p-fade{from{opacity:0}}
@keyframes p-shade{from{opacity:.3}}
@keyframes p-left{from{transform:translateX(calc(var(--w)/-2)) rotateY(90deg) rotateX(34deg)}}
@keyframes p-right{from{transform:translateX(calc(var(--w)/2)) rotateY(90deg) rotateX(-46deg)}}
@keyframes p-back{from{transform:translateZ(calc(var(--d)/-2)) translateY(calc(-.8*var(--lift))) rotateX(28deg)}}
@keyframes p-front{from{transform:translateZ(calc(var(--d)/2)) translateY(calc(-.8*var(--lift))) rotateX(-52deg)}}
@keyframes p-paper{from{transform:none}}
@keyframes p-paper-b{from{transform:rotateY(58deg)}}
@keyframes p-tape{from{transform:translateY(calc(var(--h)/-2 - 1.8*var(--lift))) rotateX(90deg) scaleX(0)}}
@keyframes p-tape-end{from{transform:translateX(calc(var(--w)/2 + .8*var(--lift))) rotateY(90deg) scaleY(0)}}
@keyframes p-roll-seen{0%{opacity:0}10%,80%{opacity:1}}
@keyframes p-roll{0%{transform:translate3d(calc(var(--w)/-2 - 14px),-52px,0);animation-timing-function:var(--land)}21%{transform:translate3d(calc(var(--w)/-2),-19px,0);animation-timing-function:var(--move)}79%{transform:translate3d(calc(var(--w)/2),-19px,0);animation-timing-function:cubic-bezier(.4,0,.8,.5)}100%{transform:translate3d(calc(var(--w)/2 + 26px),-44px,0)}}
@keyframes p-turn{from{transform:rotate(-450deg)}}
@keyframes p-label{from{opacity:0;transform:translateZ(70px) rotate(-11deg) scale(1.12)}45%{opacity:1}}
[data-bk-motion="reduce"] .bk-parcel *,[data-bk-motion="reduce"] .bk-parcel *::after{animation:none!important}
@media(prefers-reduced-motion:reduce){.bk-parcel *,.bk-parcel *::after{animation:none!important}}
`.replace(/(-?[\d.]+)px/g, "calc($1*var(--u))")}`;
