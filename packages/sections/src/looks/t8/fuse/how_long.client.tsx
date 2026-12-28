"use client";

import { useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookPrice, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { Name } from "../name";
import { say } from "../say";
import { RUBIK, titleLeading, titleType } from "../title";
import type { Device } from "./how_long";
import { hoursOf, hoursText, type Store } from "./hours";

/** Where each thing stands in the tall photo and in the wide one: the middle
 *  of its light and how far that reaches, and its button, all in parts of
 *  the photo. */
type Spot = readonly [x: number, y: number, rx: number, ry: number, bx: number, by: number];
const SPOTS: Record<Device, { tall: Spot; wide: Spot; icon: string }> = {
  tv: { tall: [41, 39, 66, 27, 41, 39], wide: [45.5, 38.5, 27, 32, 45.5, 38.5], icon: "tv" },
  fan: { tall: [11, 62, 29, 14, 12, 78.5], wide: [23, 61, 10, 17, 23, 79.5], icon: "mode_fan" },
  router: { tall: [29, 66.5, 20, 10, 33.5, 78.5], wide: [40.7, 66, 8, 12, 40.7, 79.5], icon: "wifi" },
  lamp: { tall: [59, 61, 44, 20, 59, 78.5], wide: [64, 62, 14, 21, 64, 79.5], icon: "lightbulb" },
  fridge: { tall: [92, 72, 28, 29, 89.5, 78.5], wide: [84, 72, 11.5, 32, 84, 79.5], icon: "kitchen" },
};

const CSS = `
.room{--w:max(100vw,24rem);--h:calc(var(--w)*1.7815)}
.room-photo{left:50%;top:0;width:var(--w);height:var(--h);margin-left:calc(var(--w)*-.5);-webkit-mask-image:linear-gradient(#000 80%,transparent 98%);mask-image:linear-gradient(#000 80%,transparent 98%)}
.room-light{opacity:0;transition:opacity 260ms;-webkit-mask-image:radial-gradient(ellipse var(--w1) var(--h1) at var(--x1) var(--y1),#000 34%,transparent);mask-image:radial-gradient(ellipse var(--w1) var(--h1) at var(--x1) var(--y1),#000 34%,transparent)}
.room-light[data-on]{opacity:1;animation:room-on 420ms linear}
.room-fill{transition:width 700ms cubic-bezier(.2,.9,.25,1)}
@keyframes room-on{0%{opacity:0}16%{opacity:.8}34%,52%{opacity:.2}60%,100%{opacity:1}}
${Object.entries(SPOTS).map(([d, s]) => `.room-${d}{--x1:${s.tall[0]}%;--y1:${s.tall[1]}%;--w1:${s.tall[2]}%;--h1:${s.tall[3]}%;--bx:${s.tall[4]}%;--by:${s.tall[5]}%}`).join("\n")}
@media (min-width:1024px){
.room{--h:max(56.15vw,46rem);--w:calc(var(--h)*1.781);--wall:calc(50vw - var(--w)*.085 - max(3rem,50vw - 43rem))}
${Object.entries(SPOTS).map(([d, s]) => `.room-${d}{--x1:${s.wide[0]}%;--y1:${s.wide[1]}%;--w1:${s.wide[2]}%;--h1:${s.wide[3]}%;--bx:${s.wide[4]}%;--by:${s.wide[5]}%}`).join("\n")}
}
@media (prefers-reduced-motion:reduce){.room-light[data-on]{animation:none}.room-fill{transition:none}}
`;

/** A day and a night: a full bar. */
const FULL = 24;

export interface Battery extends Store {
  name: string;
  product: SlimProduct | null;
}

export function HowLongClient({ heading, body, note, devices, batteries, locale }: { heading: string; body: string; note: string; devices: { device: Device; name: string; watts: number }[]; batteries: Battery[]; locale: LocaleCode }) {
  const [on, setOn] = useState<readonly Device[]>(() => devices.filter((d) => d.device === "lamp" || d.device === "router").map((d) => d.device));
  const rtl = readsRtl(locale);
  const watts = devices.reduce((sum, d) => sum + (on.includes(d.device) ? d.watts : 0), 0);
  return (
    <section data-how-long="" className="overflow-hidden bg-[#05070e] text-[#ffcb1f]">
      <style href="bk-how-long" precedence="bk-sections">{CSS}</style>
      <div className="room relative">
        <div className="relative h-[calc(var(--h)*.93)] overflow-hidden lg:h-[calc(var(--h)*.95)]">
          <div className="room-photo absolute">
            <div aria-hidden="true" className="absolute inset-0">
              <ScenePhoto src="/example-products/looks/t8_fuse/room-off.webp" wide="/example-products/looks/t8_fuse/room-off-wide.webp" />
            </div>
            {devices.map((d) => (
              <div key={d.device} aria-hidden="true" data-on={on.includes(d.device) ? "" : undefined} className={cn("room-light absolute inset-0", `room-${d.device}`)}>
                <ScenePhoto src="/example-products/looks/t8_fuse/room-on.webp" wide="/example-products/looks/t8_fuse/room-on-wide.webp" />
              </div>
            ))}
            {devices.map((d) => {
              const lit = on.includes(d.device);
              // Its button lies on the thing itself, which is now bright.
              const bright = lit && (d.device === "tv" || d.device === "fridge");
              return (
                <button
                  key={d.device}
                  type="button"
                  aria-pressed={lit}
                  onClick={() => setOn(lit ? on.filter((x) => x !== d.device) : [...on, d.device])}
                  className={cn("absolute left-[var(--bx)] top-[var(--by)] flex w-[4.6rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 text-[.9rem] font-bold lg:w-32 lg:gap-2 lg:text-xl", `room-${d.device}`, bright && "text-[#14100a]")}
                >
                  <span className={cn("flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-200 lg:h-16 lg:w-16", bright ? "bg-[#14100a] text-[#ffcb1f]" : lit ? "bg-[#ffcb1f] text-[#14100a]" : "bg-[#05070e]/70 ring-2 ring-inset ring-[#ffcb1f]/70")}>
                    <MaterialIcon name={SPOTS[d.device].icon} className="text-2xl lg:text-3xl" />
                  </span>
                  <span className="whitespace-nowrap">{d.name}</span>
                </button>
              );
            })}
          </div>
          {/* On a phone the line stands under the buttons it speaks of: over
              them a heading of two lines leaves it no room but the lit TV.
              On a computer the words stand to the right of the TV in every
              language, where the wall is free. A light may be lit behind
              them: a click goes through, and a dark edge keeps them readable. */}
          <div className={cn("pointer-events-none absolute inset-0 px-5 pt-12 lg:relative lg:inset-auto [text-shadow:0_0_.25rem_#05070e,0_0_.9rem_#05070e] lg:mx-auto lg:max-w-[92rem] lg:px-12 lg:pt-20", rtl ? "text-right" : "text-left")}>
            <h2
              className="font-bk-display text-[length:var(--phone)] font-black leading-[var(--leading)] lg:ml-auto lg:w-[var(--wall)] lg:text-[length:var(--wide)]"
              style={{ "--leading": titleLeading(heading, 1.18), "--phone": titleType(heading, { wide: "88vw", high: "calc(var(--h)*.2)", leading: 1.18 }, RUBIK), "--wide": titleType(heading, { wide: "var(--wall)", high: "calc(var(--h)*.36)", leading: 1.18 }, RUBIK) } as CSSProperties}
            >
              {heading}
            </h2>
            {body && <p className={cn("absolute inset-x-5 bottom-2 text-balance text-center text-lg font-medium leading-snug lg:static lg:ml-auto lg:mt-6 lg:w-[var(--wall)] lg:text-2xl", rtl ? "lg:text-right" : "lg:text-left")}>{body}</p>}
          </div>
        </div>

        <div aria-live="polite" className={cn("relative mx-auto grid max-w-[92rem] gap-2.5 px-3 pb-4 lg:gap-6 lg:px-12 lg:pb-8", batteries.length === 3 ? "lg:grid-cols-3" : batteries.length === 2 && "lg:grid-cols-2", rtl && "[direction:rtl]")}>
          {batteries.map((b, i) => (
            <BatteryRow key={i} battery={b} watts={watts} locale={locale} />
          ))}
        </div>
        <p className={cn("mx-auto max-w-[92rem] px-5 pb-12 text-sm opacity-80 lg:px-12 lg:pb-16 lg:text-lg", rtl ? "text-right [direction:rtl]" : "text-left")}>
          {watts > 0 && <b className="tabular-nums">{say(locale, `المجموع ${watts} واط. `, `${watts} watts in all. `, `کۆی گشتی ${watts} وات. `)}</b>}
          {note}
        </p>
      </div>
    </section>
  );
}

/** A battery lying on its side, charged as far as it would last. */
function BatteryRow({ battery: b, watts, locale }: { battery: Battery; watts: number; locale: LocaleCode }) {
  const hours = hoursOf(b, watts);
  const strong = watts === 0 || hours !== null;
  const inside = (
    <>
      <span aria-hidden="true" className="room-fill absolute inset-y-0 start-0 bg-[#ffcb1f]" style={{ width: `${hours === null ? 0 : Math.max(5, Math.min(100, (hours / FULL) * 100))}%` }} />
      <span className="absolute inset-0 flex items-center justify-between gap-3 px-4 mix-blend-difference lg:px-6">
        <span className="min-w-0 text-[#ffcb1f]">
          <Name locale={locale} className="text-[1rem] font-bold leading-snug lg:[--lines:2] lg:text-lg lg:leading-tight">{b.name}</Name>
          {b.product && (
            <>
              <span className="sr-only">{b.product.name}</span>
              <LookPrice product={{ price: b.product.price, compare_at_price: null }} locale={locale} className="text-[.95rem] font-medium leading-snug lg:text-lg" />
            </>
          )}
        </span>
        <span className="shrink-0 font-bk-display text-[1.45rem] font-black leading-none text-[#ffcb1f] lg:text-[2rem]">
          {hours !== null ? hoursText(hours, locale) : watts > 0 ? say(locale, "ما تكفي", "Too small", "بەس نییە") : ""}
        </span>
      </span>
    </>
  );
  const box = cn("relative block h-[4.4rem] overflow-hidden rounded-[1.2rem] ring-[3px] ring-inset ring-[#ffcb1f] transition-opacity duration-300 lg:h-24 lg:rounded-[1.6rem]", !strong && "opacity-55");
  return (
    <div className="relative me-2.5">
      {b.product ? <StoreLink href={b.product.href} className={box}>{inside}</StoreLink> : <div className={box}>{inside}</div>}
      <span aria-hidden="true" className={cn("absolute -end-2 top-[30%] h-[40%] w-2 rounded-e-md bg-[#ffcb1f]", !strong && "opacity-55")} />
    </div>
  );
}
