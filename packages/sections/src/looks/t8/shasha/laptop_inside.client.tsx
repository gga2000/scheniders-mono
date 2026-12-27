"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { FillPhoto } from "../../t3/shared";
import { quiet } from "../motion";
import { VAZIR, titleLeading, titleType } from "../title";
import type { Layer } from "./laptop_inside";

/** Each layer in the photo they were shot in together: where it begins and
 *  how wide it is, in parts of the photo's width, and its own height. */
const CUT: Record<Layer, { left: number; wide: number; tall: number }> = {
  screen: { left: 9.7, wide: 79.17, tall: 0.368 },
  keys: { left: 9.83, wide: 79.56, tall: 0.394 },
  board: { left: 11.26, wide: 77.21, tall: 0.403 },
  battery: { left: 10.48, wide: 78.26, tall: 0.406 },
  shell: { left: 10.29, wide: 79.04, tall: 0.461 },
};

/** `--spread` goes from 0, the layers lying on each other, to 1. */
const CSS = `
.inside{--w:min(112vw,40rem);--gap:calc(var(--w)*.245)}
.inside-row{height:var(--gap);translate:0 calc((var(--spread,1) - 1)*var(--i)*var(--gap)*.88)}
.inside-layer{left:calc(50% - var(--w)/2 + var(--w)*var(--left)/100);width:calc(var(--w)*var(--wide)/100);height:calc(var(--w)*var(--wide)*var(--tall)/100);transition:translate 520ms cubic-bezier(.2,1.2,.35,1),filter 320ms}
.inside[data-turned] .inside-layer{left:auto;right:calc(50% - var(--w)/2 + var(--w)*var(--left)/100)}
.inside[data-turned] .inside-layer img{scale:-1 1}
.inside-row:not([data-on]) .inside-layer{filter:brightness(.84)}
.inside-row[data-on] .inside-layer{filter:brightness(1.24) drop-shadow(0 0 1.6rem rgb(150 180 255/.5));translate:calc(var(--out)*3.2%) -5%}
.inside-name{top:calc(var(--gap)*.86);opacity:var(--spread,1)}
.inside-text{display:grid;grid-template-rows:0fr;transition:grid-template-rows 520ms cubic-bezier(.2,.9,.25,1),opacity 260ms}
.inside-row[data-on]{height:auto}
.inside-row[data-on] .inside-text{grid-template-rows:1fr}
.inside-row:not([data-on]) .inside-text{opacity:0;visibility:hidden}
@media (min-width:1024px){
.inside{--w:min(56vw,118svh,64rem);--gap:calc(var(--w)*.205)}
.inside .inside-text{display:none}
.inside-said{animation:inside-said 420ms cubic-bezier(.2,.8,.2,1) backwards}
@keyframes inside-said{from{opacity:0;translate:0 1rem}}
}
@media (prefers-reduced-motion:reduce){.inside-layer,.inside-text{transition:none}.inside-said{animation:none}}
`;

export interface Part {
  layer: Layer;
  name: string;
  text: string;
}

export function LaptopInsideClient({ heading, body, parts, locale }: { heading: string; body: string; parts: Part[]; locale: LocaleCode }) {
  const [on, setOn] = useState<Layer>(() => (parts.find((p) => p.layer === "board") ?? parts[0])?.layer);
  const stage = useRef<HTMLUListElement>(null);
  const rtl = readsRtl(locale);
  const said = parts.find((p) => p.layer === on);

  // The laptop comes apart with the page: together at the foot of the
  // window, in its layers by the time it reaches the middle.
  useEffect(() => {
    if (quiet()) return;
    const read = () => {
      const el = stage.current;
      if (!el) return;
      const { top } = el.getBoundingClientRect();
      const height = window.innerHeight;
      el.style.setProperty("--spread", Math.min(1, Math.max(0, (height * 0.92 - top) / (height * 0.6))).toFixed(3));
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  return (
    <section data-laptop-inside="" className="relative overflow-hidden bg-bk-surface py-14 text-bk-ink lg:min-h-[min(100svh,64rem)] lg:py-20" style={{ "--out": rtl ? -1 : 1 } as CSSProperties}>
      <style href="bk-laptop-inside" precedence="bk-sections">{CSS}</style>
      <div className={cn("px-5 lg:absolute lg:inset-y-0 lg:w-[46%] lg:pt-[max(5rem,14svh)]", rtl ? "text-right lg:right-0 lg:pr-[max(3rem,calc(50%-43rem))]" : "text-left lg:left-0 lg:pl-[max(3rem,calc(50%-43rem))]")}>
        <h2
          className={cn("font-bk-display text-[length:clamp(2.6rem,var(--phone),5rem)] font-black leading-[var(--leading)] lg:max-w-[min(38vw,40rem)] lg:text-[length:var(--wide)]", rtl && "lg:ml-auto")}
          style={{ "--leading": titleLeading(heading, 1.12), "--phone": titleType(heading, { wide: "88vw", high: "9rem", leading: 1.12 }, VAZIR), "--wide": titleType(heading, { wide: "min(38vw,40rem)", high: "min(20rem,34svh)", leading: 1.12 }, VAZIR) } as CSSProperties}
        >
          {heading}
        </h2>
        {body && <p className="mt-2 text-lg text-bk-ink-soft lg:mt-5 lg:text-2xl">{body}</p>}
        {/* On a computer the words stand beside the laptop, not in it. */}
        {said && (
          <div aria-live="polite" className="hidden lg:block">
            <div key={said.layer} className="inside-said mt-[min(5rem,9svh)] border-t border-white/30 pt-8">
              <p className="font-bk-display text-5xl font-black leading-[1.25]">{said.name}</p>
              <p className="mt-3 text-pretty text-2xl font-medium leading-relaxed">{said.text}</p>
            </div>
          </div>
        )}
      </div>
      <ul ref={stage} data-turned={rtl ? undefined : ""} className={cn("inside relative mt-10 pb-[calc(var(--w)*.16)] lg:mt-0 lg:w-[56%]", !rtl && "lg:ml-auto")}>
        {parts.map((p, i) => {
          const cut = CUT[p.layer];
          return (
            <li
              key={p.layer}
              data-on={p.layer === on ? "" : undefined}
              className="inside-row relative"
              style={{ "--i": i, "--left": cut.left, "--wide": cut.wide, "--tall": cut.tall, zIndex: parts.length - i } as CSSProperties}
            >
              <div className="relative h-[var(--gap)]" style={{ zIndex: parts.length - i }}>
                <button type="button" aria-expanded={p.layer === on} aria-label={p.name} onClick={() => setOn(p.layer)} className="inside-layer absolute top-0 block">
                  <FillPhoto src={`/example-products/looks/t8_shasha/inside-${p.layer}.webp`} sizes="(min-width:1024px) 46vw, 90vw" className="object-contain" />
                </button>
                <span aria-hidden="true" className={cn("inside-name pointer-events-none absolute z-10 flex items-center gap-1 text-[1.05rem] font-bold leading-tight lg:text-xl", rtl ? "right-4 flex-row-reverse lg:right-[2%]" : "left-4 lg:left-[2%]", p.layer === on && "invisible")}>
                  <MaterialIcon name="add" className="text-xl" />
                  {p.name}
                </span>
              </div>
              <div className={cn("inside-text relative z-20", rtl ? "text-right" : "text-left")}>
                <div className="overflow-hidden">
                  <div className="px-5 pb-6 pt-[calc(var(--w)*.1)]">
                    <p className="font-bk-display text-[1.9rem] font-black leading-[1.25]">{p.name}</p>
                    <p className="mt-1 text-pretty text-lg font-medium leading-relaxed">{p.text}</p>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
