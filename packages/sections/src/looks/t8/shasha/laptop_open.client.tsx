"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { ScenePhoto } from "../../t3/shared";
import { say } from "../say";
import { VAZIR, titleType } from "../title";
import { DESKTOP_CSS, Desktop } from "./desktop";
import type { Folder } from "./folders";
import { makePad } from "./pad";

/** The lid stands in the photo's own space: these numbers are where the lid,
 *  the hinge and the trackpad are in the photo, and how far the camera stood.
 *  On a phone the photo is a tall one, wider than the window; on a computer a
 *  wide one with the laptop in the half the words leave free. */
const CSS = `
.lap{--high:max(30rem,min(100svh - 2.25rem,58rem));--lap:min(146.6vw,(var(--high) - 15rem)*1.7);--photo:calc(var(--lap)*1.474);--hinge:calc(var(--photo)*.27337);height:var(--high)}
.lap-room{width:var(--lap);height:var(--photo);left:calc(50% - var(--lap)*.494);bottom:calc(var(--photo)*-.0982 + 2.25rem);perspective:calc(var(--hinge)*4.55);perspective-origin:49.4% 32.9%;-webkit-mask-image:linear-gradient(transparent,#000 12%);mask-image:linear-gradient(transparent,#000 12%)}
.lap-lid{left:17.862%;top:50.239%;width:63.08%;height:27.337%;transform-origin:50% 100%;transform-style:preserve-3d;animation:lap-open 1900ms 700ms cubic-bezier(.5,0,.12,1) both}
.lap-pad{left:28%;top:82.6%;width:44%;height:9.6%}
.lap-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.lap-back{transform:rotateX(180deg);border-radius:4.5%/7%;background:linear-gradient(200deg,#0c2280,#071558 45%,#040c38);box-shadow:inset 0 0 0 1px rgb(120 150 255/.3)}
.lap-screen{left:2.9%;top:7%;width:94.1%;height:85%;container-type:inline-size;animation:lap-on 700ms 1500ms ease-out backwards}
.lap-slit{left:9.4%;top:89.1%;width:80.6%;height:1.1%;background:#dfe8ff;filter:blur(3px);box-shadow:0 0 28px 6px #7fa0ff;animation:lap-slit 1500ms ease-in both}
.lap-dark{background:radial-gradient(90% 60% at 50% 88%,rgb(2 8 48/.62),rgb(1 5 34/.94) 70%);animation:lap-dawn 1500ms 1150ms ease-in-out both}
.lap-arrow{width:clamp(1.9rem,9.5%,4.2rem);transition:scale 160ms}
.lap-words{animation:lap-words 900ms 1500ms cubic-bezier(.2,.8,.2,1) backwards}
.lap-hint{animation:lap-hint 1700ms 2900ms ease-in-out infinite both}
@keyframes lap-open{from{transform:rotateX(-88deg)}to{transform:none}}
@keyframes lap-on{from{opacity:0}}
@keyframes lap-dawn{from{opacity:1}to{opacity:0}}
@keyframes lap-slit{0%{opacity:.2;transform:scaleX(.92)}55%{opacity:1;transform:none}to{opacity:0}}
@keyframes lap-words{from{opacity:.35}}
@keyframes lap-hint{0%,100%{opacity:.35}50%{opacity:1}}
@media (min-width:1024px){
.lap{--high:max(33rem,min(100svh - 2.25rem,60rem));--lap:min(204.8vw,(var(--high) - 8.5rem)*4.99);--photo:calc(var(--lap)*.36767);--hinge:calc(var(--photo)*.37305)}
.lap-room{left:calc(var(--at) - var(--lap)*.498);bottom:calc(var(--photo)*-.134 + 3rem);perspective-origin:49.8% 10%;-webkit-mask-image:linear-gradient(transparent,#000 9%);mask-image:linear-gradient(transparent,#000 9%)}
.lap-lid{left:39.057%;top:32.096%;width:21.479%;height:37.305%}
.lap-pad{left:43%;top:77%;width:14%;height:10.5%}
.lap-slit{left:36.2%;top:85.4%;width:27.4%}
}
@media (prefers-reduced-motion:reduce){.lap-lid,.lap-screen,.lap-slit,.lap-dark,.lap-words,.lap-hint{animation:none}.lap-slit,.lap-dark{display:none}}
${DESKTOP_CSS}`;

export function LaptopOpenClient({ heading, body, line, folders, shop, locale }: { heading: string; body: string; line: string; folders: Folder[]; shop: string; locale: LocaleCode }) {
  const screen = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const [used, setUsed] = useState(false);
  const [pad] = useState(() => makePad(() => ({ screen: screen.current, arrow: arrow.current }), () => setUsed(true)));
  const rtl = readsRtl(locale);

  useEffect(() => pad.start(2900), [pad]);

  return (
    <section data-laptop-open="" className="bg-[#00115a] text-[#f7f9ff]" style={{ "--at": rtl ? "33%" : "67%" } as CSSProperties}>
      <style href="bk-laptop-open" precedence="bk-sections">{CSS}</style>
      <div className="lap relative overflow-hidden">
        <div className="lap-room absolute">
          <div aria-hidden="true" className="absolute inset-0">
            <ScenePhoto src="/example-products/looks/t8_shasha/desk.webp" wide="/example-products/looks/t8_shasha/desk-wide.webp" priority />
          </div>
          {/* The room is dark until the screen is on; only the lid's edge glows. */}
          <div aria-hidden="true" className="lap-dark pointer-events-none absolute -inset-[30%] opacity-0" />
          <span aria-hidden="true" className="lap-slit absolute rounded-full opacity-0" />
          <div className="lap-lid absolute">
            <span aria-hidden="true" className="lap-face lap-back" />
            <div className="lap-face">
              <div ref={screen} className="lap-screen absolute overflow-hidden lg:cursor-none lg:[&_*]:cursor-none" onPointerMove={(e) => e.pointerType === "mouse" && pad.over(e)} onPointerDown={pad.over}>
                <Desktop shop={shop} line={line} folders={folders} locale={locale} />
              </div>
              {/* The lid itself: a frame with nothing in its middle. */}
              <span aria-hidden="true" className="pointer-events-none absolute inset-0">
                <ScenePhoto src="/example-products/looks/t8_shasha/lid.webp" priority />
              </span>
              <span aria-hidden="true" className="pointer-events-none absolute left-[2.9%] top-[7%] h-[85%] w-[94.1%]">
                <Arrow ref={arrow} />
              </span>
            </div>
          </div>
          <div
            aria-hidden="true"
            onPointerDown={pad.onPointerDown}
            onPointerMove={pad.onPointerMove}
            onPointerUp={pad.onPointerUp}
            onPointerCancel={pad.onPointerUp}
            className="lap-pad absolute flex touch-none cursor-pointer select-none items-center justify-center"
          >
            {!used && <span className="lap-hint text-[.95rem] font-bold text-[#f7f9ff] opacity-0 [text-shadow:0_0_12px_#001a8a] lg:text-lg">{say(locale, "حرّك إصبعك هنا", "Slide your finger here", "پەنجەت لێرە بجوڵێنە")}</span>}
          </div>
        </div>

        <div className={cn("lap-words pointer-events-none absolute inset-x-0 top-0 flex h-[calc(var(--high)-2.25rem-var(--lap)*.589)] flex-col justify-center px-5 pt-16 text-center lg:h-full lg:w-1/2 lg:pt-20", rtl ? "lg:left-auto lg:pr-[max(3rem,calc(50%-43rem))] lg:text-right" : "lg:right-auto lg:pl-[max(3rem,calc(50%-43rem))] lg:text-left")}>
          <h1
            className="font-bk-display text-[length:clamp(2.6rem,var(--phone),7.5rem)] font-black leading-[1.12] lg:text-[length:var(--wide)]"
            style={{ "--phone": titleType(heading, { wide: "88vw", high: "(var(--high) - 2.25rem - var(--lap)*.589 - 7.5rem)", leading: 1.12 }, VAZIR), "--wide": titleType(heading, { wide: "min(38vw,40rem)", high: "min(26rem,46svh)", leading: 1.12 }, VAZIR) } as CSSProperties}
          >
            {heading}
          </h1>
          {body && <p className={cn("mx-auto mt-2 max-w-[21rem] text-pretty text-[1.05rem] font-medium leading-snug text-[#f7f9ff]/90 [@media(max-height:600px)]:hidden lg:mt-6 lg:max-w-[30rem] lg:text-2xl lg:leading-snug lg:[@media(max-height:600px)]:block", rtl ? "lg:mr-0" : "lg:ml-0")}>{body}</p>}
        </div>
      </div>
    </section>
  );
}

function Arrow({ ref }: { ref: React.Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className="lap-arrow absolute left-1/2 top-[62%] block drop-shadow-[0_6px_10px_rgb(0_10_80/.45)]">
      <svg viewBox="0 0 40 52" className="block w-full">
        <path d="M3 3 L3 41 L12.5 32.5 L18.6 47.6 L26.4 44.4 L20.2 29.6 L33 28.6 Z" fill="#f7f9ff" stroke="#0a1fb0" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
