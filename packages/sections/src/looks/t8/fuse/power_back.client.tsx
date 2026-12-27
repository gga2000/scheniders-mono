"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, ScenePhoto } from "../../t3/shared";
import { RUBIK, titleLeading, titleType } from "../title";
import { makeLever } from "./lever";
import { NIGHT_CSS } from "./night";

/** Everything stands round the hub the lever turns on: the photo is placed so
 *  that its hub is there, and so are the lever and the words beside it. On an
 *  upright iPad the stage is lower than the screen, or those words run out. */
const CSS = `${NIGHT_CSS}
.fuse{--high:max(33rem,min(100svh - var(--above,2.25rem),54rem));--w:max(100vw,calc(var(--high)/1.1517));--hub-x:50%;--hub-y:calc(var(--high) - var(--w)*.4653);--r:calc(var(--w)*.0415);--beside:calc(var(--w)*.208);height:var(--high)}
.fuse-photo{left:calc(var(--hub-x) - var(--w)*.5);top:calc(var(--hub-y) - var(--w)*.68637);width:var(--w);height:calc(var(--w)*1.1517)}
.fuse-lever{left:calc(var(--hub-x) - var(--r));top:calc(var(--hub-y) - var(--r)*6.8);width:calc(var(--r)*2);height:calc(var(--r)*7.8125);transform-origin:50% 87.06%}
.fuse-glow{left:calc(var(--hub-x) - var(--r)*8);top:calc(var(--hub-y) - var(--r)*10);width:calc(var(--r)*16);height:calc(var(--r)*14);background:radial-gradient(closest-side,rgb(255 200 40/.3),rgb(255 190 0/0));transition:opacity 300ms}
.fuse-side{top:calc(var(--hub-y) - var(--r)*2.1);transition:opacity 260ms,color 260ms}
.fuse-lit{opacity:0;transition:opacity 170ms}
.fuse[data-lit] .fuse-lit{opacity:1;animation:fuse-on 760ms linear}
.fuse-ember{left:46%;top:30.2%;width:8%;aspect-ratio:1;background:radial-gradient(closest-side,#ff9a2e,rgb(255 120 0/0));opacity:0;transition:opacity 1500ms}
.fuse[data-lit] .fuse-ember{opacity:1;transition:none}
.fuse[data-lit] .fuse-word{animation:fuse-word 520ms 170ms cubic-bezier(.2,1.6,.35,1) backwards}
.fuse-pull{animation:fuse-pull 1300ms ease-in-out infinite alternate}
@keyframes fuse-on{0%{opacity:0}7%{opacity:.8}18%{opacity:.14}52%{opacity:.2}60%,100%{opacity:1}}
@keyframes fuse-word{from{opacity:0;scale:.55}30%{opacity:1}}
@keyframes fuse-pull{to{translate:calc(var(--on)*.7rem) 0}}
@media (min-width:1024px){
.fuse{--high:max(34rem,min(100svh - var(--above,2.25rem),60rem,68vw));--w:max(126vw,calc(var(--high)*3.2));--hub-x:27%;--hub-y:calc(var(--high)*.6);--r:calc(var(--w)*.0162);--beside:calc(var(--w)*.083);--side:max(3rem,calc(50% - 43rem))}
.fuse[data-turned]{--hub-x:73%}
.fuse-photo{left:calc(var(--hub-x) - var(--w)*.3851);top:calc(var(--hub-y) - var(--w)*.2277);height:calc(var(--w)*.40667)}
.fuse[data-turned] .fuse-photo{left:calc(var(--hub-x) - var(--w)*.6149);scale:-1 1}
.fuse-ember{left:37%;top:22%;width:3.2%}
}
@media (prefers-reduced-motion:reduce){.fuse[data-lit] :is(.fuse-lit,.fuse-word),.fuse-pull{animation:none}}
`;

export function PowerBackClient({
  dark,
  lit: back,
  from,
  to,
  hint,
  button,
  follows,
  locale,
}: {
  dark: string;
  lit: string;
  from: string;
  to: string;
  hint: string;
  button: { label: string; href: string } | null;
  follows: boolean;
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  // The light is where the eye goes next: to the left of an Arabic page.
  const on = rtl ? -1 : 1;
  const [lit, setLit] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const arm = useRef<HTMLDivElement>(null);
  const hub = useRef<HTMLSpanElement>(null);
  const [lever] = useState(() => makeLever(on, () => hub.current, (angle) => arm.current?.style.setProperty("transform", `rotate(${angle.toFixed(2)}deg)`), setLit));

  useEffect(() => (stage.current ? lever.start(stage.current) : undefined), [lever]);

  const size = (text: string) =>
    ({
      "--leading": titleLeading(text, 1.12),
      "--phone": titleType(text, { wide: "89vw", high: "(var(--hub-y) - var(--w)*.4 - 4.7rem)", leading: 1.12, worth: 1.25 }, RUBIK),
      "--wide": titleType(text, { wide: "min(46vw,48rem)", high: "min(27rem,var(--high)*.48)", leading: 1.12 }, RUBIK),
    }) as CSSProperties;
  const word = "col-start-1 row-start-1 block max-w-[89vw] text-balance font-bk-display text-[length:var(--phone)] font-black leading-[var(--leading)] lg:max-w-[min(46vw,48rem)] lg:text-[length:var(--wide)]";
  const side = (at: 1 | -1) => ({ left: `calc(var(--hub-x) + ${at}*var(--beside))` });

  return (
    // `data-power` turns the lights of the whole page off (./night).
    <section data-power-back="" data-power={follows && !lit ? "off" : undefined} className={cn("transition-colors duration-300", lit ? "bg-[#f3b200] text-[#14100a]" : "bg-[#05070e] text-[#ffcb1f]")}>
      <style href="bk-power-back" precedence="bk-sections">{CSS}</style>
      <div ref={stage} data-lit={lit ? "" : undefined} data-turned={rtl ? undefined : ""} className="fuse relative select-none overflow-hidden" style={{ "--on": on } as CSSProperties}>
        <div aria-hidden="true" className="fuse-photo absolute">
          <ScenePhoto src="/example-products/looks/t8_fuse/switch-off.webp" wide="/example-products/looks/t8_fuse/switch-off-wide.webp" priority />
          {/* What the filament keeps for a moment when it goes dark again. */}
          <span className="fuse-ember absolute rounded-full" />
          <span className="fuse-lit absolute inset-0">
            <ScenePhoto src="/example-products/looks/t8_fuse/switch-on.webp" wide="/example-products/looks/t8_fuse/switch-on-wide.webp" priority />
          </span>
        </div>
        <span aria-hidden="true" className={cn("fuse-glow absolute rounded-full", lit && "opacity-0")} />

        {/* The shadow falls from the bulb, however the lever lies. */}
        <div aria-hidden="true" className={cn("absolute inset-0", lit ? "[filter:drop-shadow(0_.9rem_.5rem_rgb(110_62_0/.5))]" : "[filter:drop-shadow(0_.8rem_.8rem_#000)]")}>
          <div ref={arm} className={cn("fuse-lever absolute transition-[filter] duration-200", !lit && "brightness-[.86]")} style={{ transform: `rotate(${-on * 47}deg)` }}>
            <FillPhoto src="/example-products/looks/t8_fuse/lever.webp" sizes="160px" priority className="object-fill" />
          </div>
        </div>
        <span ref={hub} aria-hidden="true" className="absolute left-[var(--hub-x)] top-[var(--hub-y)] h-px w-px" />

        {from && <span aria-hidden="true" className={cn("fuse-side absolute w-max max-w-[calc(100vw-var(--beside)*2-.5rem)] -translate-x-1/2 text-center text-[1.05rem] font-bold leading-tight lg:max-w-none lg:text-2xl", lit && "opacity-45")} style={side(on === 1 ? -1 : 1)}>{from}</span>}
        {to && <span aria-hidden="true" className={cn("fuse-side absolute w-max max-w-[calc(100vw-var(--beside)*2-.5rem)] -translate-x-1/2 text-center text-[1.05rem] font-bold leading-tight lg:max-w-none lg:text-2xl", !lit && "opacity-50")} style={side(on)}>{to}</span>}

        <button
          type="button"
          role="switch"
          aria-checked={lit}
          aria-label={hint || to || dark}
          onPointerDown={lever.onPointerDown}
          onPointerMove={lever.onPointerMove}
          onPointerUp={lever.onPointerUp}
          onPointerCancel={lever.onPointerCancel}
          // A press of a key has no pointer.
          onClick={(e) => e.detail === 0 && lever.toggle()}
          className="absolute left-[calc(var(--hub-x)-var(--r)*6.4)] top-[calc(var(--hub-y)-var(--r)*7.4)] h-[calc(var(--r)*10)] w-[calc(var(--r)*12.8)] cursor-grab touch-pan-y rounded-[2rem] active:cursor-grabbing"
        />

        <h1
          aria-live="polite"
          className={cn("pointer-events-none absolute inset-x-0 top-[3.9rem] grid h-[calc(var(--hub-y)-var(--w)*.4-3.9rem)] place-items-center text-center lg:top-24 lg:h-[calc(var(--high)*.48)] lg:w-1/2 lg:content-center", rtl ? "lg:left-auto lg:right-[var(--side)] lg:justify-items-end lg:text-right" : "lg:left-[var(--side)] lg:right-auto lg:justify-items-start lg:text-left")}
        >
          <span dir="auto" aria-hidden={lit} className={cn(word, "transition-opacity duration-200", lit && "opacity-0")} style={size(dark)}>{dark}</span>
          <span dir="auto" aria-hidden={!lit} className={cn(word, "fuse-word", !lit && "opacity-0")} style={size(back)}>{back}</span>
        </h1>

        <div className={cn("pointer-events-none absolute inset-x-4 bottom-5 grid place-items-center lg:inset-x-auto lg:bottom-[max(4rem,calc(var(--high)*.146))]", rtl ? "lg:right-[var(--side)] lg:justify-items-end" : "lg:left-[var(--side)] lg:justify-items-start")}>
          {hint && (
            <span aria-hidden="true" className={cn("col-start-1 row-start-1 flex min-h-14 items-center gap-2 text-lg font-bold transition-opacity duration-200 lg:text-3xl", rtl && "flex-row-reverse", lit && "opacity-0")}>
              {hint}
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="fuse-pull text-2xl lg:text-4xl" />
            </span>
          )}
          {button && (
            <StoreLink
              href={button.href}
              tabIndex={lit ? undefined : -1}
              aria-hidden={!lit}
              className={cn("col-start-1 row-start-1 flex min-h-14 items-center gap-2 rounded-full bg-[#14100a] px-7 text-lg font-bold text-[#ffc814] transition-[opacity,translate] duration-300 lg:min-h-[4.5rem] lg:px-10 lg:text-2xl", rtl && "flex-row-reverse", lit ? "pointer-events-auto" : "translate-y-3 opacity-0", PRESSABLE)}
            >
              {button.label}
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}
