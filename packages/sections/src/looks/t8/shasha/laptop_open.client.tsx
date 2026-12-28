"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { ScenePhoto } from "../../t3/shared";
import { say } from "../say";
import { VAZIR, titleLeading, titleType } from "../title";
import { DESKTOP_CSS, Desktop } from "./desktop";
import type { Folder } from "./folders";
import { makePad } from "./pad";

/** The lid stands in the photo's own space: these numbers are where the lid,
 *  the hinge and the trackpad are in the photo, and how far the camera stood.
 *  On a phone the photo is a tall one, wider than the window; on a computer a
 *  wide one with the laptop in the half the words leave free: `--room` is
 *  what they have, from the page's edge to the laptop. The lid's shadow
 *  is a photo of its own, so it can grow out as the lid goes up. */
const CSS = `
.lap{--high:max(30rem,min(100svh - var(--above,2.25rem),58rem));--lap:min(131vw,(var(--high) - 15rem)*1.44);--photo:calc(var(--lap)*1.97656);--hinge:calc(var(--photo)*.2421);height:var(--high)}
.lap-room{width:var(--lap);height:var(--photo);left:calc(50% - var(--lap)*.4987);bottom:calc(var(--photo)*-.1446 + 2.25rem);perspective:calc(var(--hinge)*4.914);perspective-origin:48.5% 36.3%;-webkit-mask-image:linear-gradient(transparent,#000 10%),linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(transparent,#000 10%),linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-composite:intersect}
.lap-lid{left:14.583%;top:50.395%;width:70.573%;height:24.21%;transform-origin:50% 100%;transform-style:preserve-3d;animation:lap-open 1500ms 450ms cubic-bezier(.5,0,.12,1) both}
.lap-pad{left:27%;top:79%;width:46%;height:8%}
.lap-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.lap-back{transform:rotateX(180deg);border-radius:4.5%/7%;background:linear-gradient(112deg,transparent 28%,rgb(196 212 255/.3) 44%,transparent 60%),linear-gradient(200deg,#2b5df6,#1a46e8 45%,#1036d2);box-shadow:inset 0 0 0 1px rgb(190 206 255/.4)}
.lap-glass,.lap-screen,.lap-point{left:2.4%;top:6.1%;width:95.2%;height:86.2%}
.lap-glass{background:linear-gradient(122deg,#1a2f96,#0a1557 42%,#0e1f74)}
.lap-screen{container-type:inline-size}
.lap-screen,.lap-point{animation:lap-on 600ms 1250ms ease-out backwards}
.lap-shade{left:84.375%;top:71.542%;width:15.625%;height:4.347%;animation:lap-shade 1300ms 650ms cubic-bezier(.5,0,.12,1) backwards}
.lap-arrow{width:clamp(1.9rem,9.5%,4.2rem);transition:opacity 160ms}
.lap-hint{animation:lap-hint 900ms 2300ms ease-in-out infinite alternate}
@keyframes lap-open{from{transform:rotateX(-88deg)}to{transform:none}}
@keyframes lap-on{from{opacity:0}}
@keyframes lap-shade{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@keyframes lap-hint{to{opacity:1}}
@media (min-width:1024px){
.lap{--high:max(33rem,min(100svh - var(--above,2.25rem),60rem));--lap:min(204.8vw,(var(--high) - 8.5rem)*4.99);--photo:calc(var(--lap)*.36782);--hinge:calc(var(--photo)*.37305);--room:calc(67vw - var(--lap)*.12 - max(3rem,50vw - 43rem) - 1rem)}
.lap-room{left:calc(var(--at) - var(--lap)*.498);bottom:calc(var(--photo)*-.134 + 3rem);perspective:calc(var(--hinge)*4.43);perspective-origin:49.6% 11.8%;-webkit-mask-image:linear-gradient(transparent,#000 9%);mask-image:linear-gradient(transparent,#000 9%)}
.lap-lid{left:39.152%;top:32.161%;width:21.36%;height:37.305%}
.lap-pad{left:43%;top:77%;width:14%;height:10.5%}
.lap-shade{left:60.872%;top:70.312%;width:7.8%;height:6.25%}
}
@media (prefers-reduced-motion:reduce){.lap-lid,.lap-screen,.lap-point,.lap-shade,.lap-hint{animation:none}.lap-hint{opacity:1}}
${DESKTOP_CSS}`;

export function LaptopOpenClient({ heading, body, line, folders, shop, locale }: { heading: string; body: string; line: string; folders: Folder[]; shop: string; locale: LocaleCode }) {
  const screen = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const [used, setUsed] = useState(false);
  const [pad] = useState(() => makePad(() => ({ screen: screen.current, arrow: arrow.current }), () => setUsed(true)));
  const rtl = readsRtl(locale);

  useEffect(() => pad.start(2200), [pad]);

  return (
    <section data-laptop-open="" className="bg-[#0f33c4] text-[#f7f9ff]" style={{ "--at": rtl ? "33%" : "67%" } as CSSProperties}>
      <style href="bk-laptop-open" precedence="bk-sections">{CSS}</style>
      <div className="lap relative overflow-hidden">
        <div className="lap-room absolute">
          <div aria-hidden="true" className="absolute inset-0">
            <ScenePhoto src="/example-products/looks/t8_shasha/desk.webp" wide="/example-products/looks/t8_shasha/desk-wide.webp" priority />
          </div>
          <div aria-hidden="true" className="lap-shade pointer-events-none absolute">
            <ScenePhoto src="/example-products/looks/t8_shasha/shade.webp" wide="/example-products/looks/t8_shasha/shade-wide.webp" className="object-fill" />
          </div>
          <div className="lap-lid absolute">
            <span aria-hidden="true" className="lap-face lap-back" />
            <div className="lap-face">
              <span aria-hidden="true" className="lap-glass absolute" />
              <div ref={screen} className="lap-screen absolute overflow-hidden lg:cursor-none lg:[&_*]:cursor-none" onPointerMove={(e) => e.pointerType === "mouse" && pad.over(e)} onPointerDown={pad.over}>
                <Desktop shop={shop} line={line} folders={folders} locale={locale} />
              </div>
              {/* The lid itself: a frame with nothing in its middle. */}
              <span aria-hidden="true" className="pointer-events-none absolute inset-0">
                <ScenePhoto src="/example-products/looks/t8_shasha/lid.webp" wide="/example-products/looks/t8_shasha/lid-wide.webp" priority />
              </span>
              <span aria-hidden="true" className="lap-point pointer-events-none absolute">
                <Arrow ref={arrow} />
              </span>
            </div>
          </div>
          <div
            aria-hidden="true"
            onPointerDown={pad.onPointerDown}
            onPointerMove={pad.onPointerMove}
            onPointerUp={pad.onPointerUp}
            onPointerCancel={pad.onPointerCancel}
            className="lap-pad absolute flex touch-none cursor-pointer select-none items-center justify-center"
          >
            {!used && <span className="lap-hint text-[.95rem] font-bold text-[#f7f9ff] opacity-0 [text-shadow:0_0_12px_#001a8a] lg:text-lg">{say(locale, "حرّك إصبعك هنا", "Slide your finger here", "پەنجەت لێرە بجوڵێنە")}</span>}
          </div>
        </div>

        <div className={cn("pointer-events-none absolute inset-x-0 top-0 flex h-[calc(var(--high)-2.25rem-var(--lap)*.695)] flex-col justify-center px-5 pt-16 text-center lg:h-full lg:w-1/2 lg:pt-20", rtl ? "lg:left-auto lg:pr-[max(3rem,calc(50%-43rem))] lg:text-right" : "lg:right-auto lg:pl-[max(3rem,calc(50%-43rem))] lg:text-left")}>
          <h1
            className={cn("font-bk-display text-[length:clamp(2.6rem,var(--phone),7.5rem)] font-black leading-[var(--leading)] lg:max-w-[min(38vw,40rem,var(--room))] lg:text-[length:var(--wide)]", rtl && "lg:ml-auto")}
            style={{ "--leading": titleLeading(heading, 1.12), "--phone": titleType(heading, { wide: "88vw", high: "(var(--high) - 2.25rem - var(--lap)*.695 - 7.5rem)", leading: 1.12 }, VAZIR), "--wide": titleType(heading, { wide: "min(38vw,40rem,var(--room))", high: "min(26rem,46svh)", leading: 1.12 }, VAZIR) } as CSSProperties}
          >
            {heading}
          </h1>
          {body && <p className={cn("mx-auto mt-2 max-w-[21rem] text-pretty text-[1.05rem] font-medium leading-snug text-[#f7f9ff]/90 [@media(max-height:600px)]:hidden lg:mt-6 lg:max-w-[min(30rem,var(--room))] lg:text-2xl lg:leading-snug lg:[@media(max-height:600px)]:block", rtl ? "lg:mr-0" : "lg:ml-0")}>{body}</p>}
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
