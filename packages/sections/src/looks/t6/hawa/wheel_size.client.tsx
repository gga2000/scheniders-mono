"use client";

import { useState } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, type SlimProduct } from "../../t3/shared";
import { heightFor, SHORTEST, suits, TALLEST, wheelFor } from "./fit";
import { ASPHALT, GLOW, LEAN, LIME, PHOTOS, TAR } from "./street";

/** The picture's square is a little larger than the tyre in it. */
const TYRE = 731 / 760;

const CSS = `
.wheel-size{container-type:inline-size;--ground:8.5rem;--small:20cqw;--large:47cqw;--side:1.25rem}
@media (min-width:1024px){.wheel-size{--ground:10rem;--small:9cqw;--large:23cqw;--side:4rem}}
.wheel-size{--d:calc(var(--small) + (var(--large) - var(--small))*var(--t));--x:calc(var(--side) + (100cqw - 2*var(--side) - var(--d))*var(--t))}
.wheel-place{width:var(--d);height:var(--d);bottom:calc(var(--ground)*.3)}
.wheel-turn{transition:transform 140ms linear}
.wheel-hint{animation:wheel-hint 300ms ease-out}
@keyframes wheel-hint{from{opacity:0}}
.wheel-range{-webkit-appearance:none;appearance:none;background:none;touch-action:pan-y;cursor:grab}
.wheel-range:active{cursor:grabbing}
.wheel-range::-webkit-slider-thumb{-webkit-appearance:none;width:var(--d);height:14rem;opacity:0}
.wheel-range::-moz-range-thumb{width:var(--d);height:14rem;border:0;opacity:0}
@media (prefers-reduced-motion:reduce){.wheel-turn{transition:none}.wheel-hint{animation:none}}
`;

export function WheelSizeClient({
  heading,
  line,
  ask,
  bikes,
  locale,
}: {
  heading: string;
  line: string;
  ask: { label: string; number: string } | null;
  bikes: { product: SlimProduct; sizes: string[] }[];
  locale: LocaleCode;
}) {
  const [cm, setCm] = useState(() => heightFor(bikes[0]?.sizes ?? []) ?? 168);
  const rtl = readsRtl(locale);
  const inches = wheelFor(cm);
  const t = (cm - SHORTEST) / (TALLEST - SHORTEST);
  const found = bikes.filter((b) => b.sizes.some((s) => suits(s, cm))).slice(0, 4);
  // It rolls without slipping: about three turns from one end to the other.
  const turn = t * 1100 * (rtl ? -1 : 1);
  const edge = rtl ? "right" : "left";
  // The line stands on the half of the floor that the wheel leaves free.
  const lineOnRight = t > 0.5 === rtl;
  const message = say(locale, `مرحبا، طولي ${cm} سم. شنو عدكم بعجل ${inches}؟`, `Hi, I am ${cm} cm tall. What do you have with ${inches} inch wheels?`);
  return (
    <section data-wheel-size="" className="wheel-size relative overflow-hidden" style={{ backgroundColor: LIME, color: TAR, ["--t" as string]: t }}>
      <style href="bk-wheel-size" precedence="bk-sections">{CSS}</style>
      <div className="relative h-[35rem] lg:h-[max(40rem,54cqw)]">
        <div className="absolute inset-x-0 bottom-[calc(var(--ground)-1px)] top-0 bg-[length:100%_100%]" style={{ backgroundImage: `url(${PHOTOS}/wall.webp)` }}>
          <div aria-hidden="true" className={cn("absolute inset-0 bg-[length:auto_118%] bg-repeat-x opacity-50", rtl ? "bg-[position:-14rem_0] lg:bg-[position:-8rem_0]" : "-scale-x-100 bg-[position:-14rem_0] lg:bg-[position:-8rem_0]")} style={{ backgroundImage: `url(${PHOTOS}/palms.webp)` }} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[var(--ground)] bg-[length:100%_100%]" style={{ backgroundImage: `url(${PHOTOS}/floor.webp)` }} />

        <div className={cn("relative px-5 pt-12 lg:px-16 lg:pt-20", rtl ? "text-right" : "text-left")}>
          <h2 className={cn("font-bk-display text-[2.6rem] font-black leading-[1.15] lg:text-[5rem]", LEAN, rtl ? "origin-top-right" : "origin-bottom-left")}>{heading}</h2>
          <p aria-hidden="true" className={cn("mt-1 flex items-baseline gap-3 font-bk-display font-black leading-none tabular-nums", LEAN, rtl && "flex-row-reverse")}>
            <span className="text-[min(7.4rem,30cqw)] lg:text-[clamp(10rem,16.7cqw,17rem)]">{cm}</span>
            <span className="text-3xl lg:text-6xl">{say(locale, "سم", "cm")}</span>
          </p>
        </div>

        <div aria-hidden="true" className="wheel-place pointer-events-none absolute" style={{ [edge]: "var(--x)" }}>
          <span className="absolute inset-x-[4%] bottom-[-3.5%] h-[9%] rounded-[50%] bg-[#2c3300] opacity-60 blur-[6px]" />
          <span className="wheel-turn absolute inset-0 block" style={{ transform: `rotate(${turn.toFixed(1)}deg)` }}>
            <Image src={`${PHOTOS}/wheel.webp`} alt="" fill sizes="(min-width:1024px) 24vw, 48vw" style={{ transform: `scale(${(1 / TYRE).toFixed(3)})` }} />
          </span>
          <span className="absolute bottom-[calc(100%+.9rem)] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-5 py-2.5 font-bk-display text-lg font-black leading-none lg:px-8 lg:py-4 lg:text-3xl" style={{ backgroundColor: TAR, color: GLOW }}>
            <span className={cn("inline-block", LEAN)}>{say(locale, `عجل ${inches}`, `${inches} inch`)}</span>
          </span>
        </div>
        <input
          type="range"
          min={SHORTEST}
          max={TALLEST}
          value={cm}
          onChange={(e) => setCm(Number(e.target.value))}
          aria-label={heading}
          aria-valuetext={say(locale, `${cm} سم، عجل ${inches}`, `${cm} cm, ${inches} inch wheels`)}
          className={cn("wheel-range absolute inset-x-[var(--side)] bottom-2 h-56 lg:h-80", rtl && "[direction:rtl]")}
          style={{ width: "calc(100% - 2*var(--side))" }}
        />
        {line && <p key={String(lineOnRight)} className={cn("wheel-hint pointer-events-none absolute bottom-4 text-base font-bold lg:bottom-7 lg:text-xl", lineOnRight ? "right-5 lg:right-16" : "left-5 lg:left-16")}>{line}</p>}
      </div>

      {(found.length > 0 || ask) && (
        <div className="relative pb-12 pt-6 text-[#f4f7dc] lg:pb-20 lg:pt-12" style={{ background: ASPHALT }}>
          {found.length > 0 && (
            <div className={cn("flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 [scrollbar-width:none] lg:gap-8 lg:px-16", rtl && "[direction:rtl]")}>
              {found.map(({ product: p }) => (
                <StoreLink
                  key={p.id}
                  href={p.href}
                  className={cn(
                    "group block shrink-0 snap-start",
                    rtl ? "text-right" : "text-left",
                    found.length === 1 ? "w-full lg:flex lg:items-center lg:gap-16" : found.length === 2 ? "w-[78cqw] lg:w-[calc(50%-1rem)]" : "w-[78cqw] lg:w-[29cqw]",
                    PRESSABLE,
                  )}
                >
                  <span className={cn("relative block aspect-[4/3] overflow-hidden bg-[#2a2f1c]", found.length === 1 && "lg:w-[48cqw] lg:shrink-0")}>
                    {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 48vw, 100vw" className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />}
                  </span>
                  <span className={cn("mt-4 block", found.length === 1 ? "lg:mt-0" : "lg:mt-6")}>
                    <span className={cn("block text-xl font-bold leading-snug", found.length === 1 ? "lg:text-4xl" : "lg:text-2xl")}>{p.name}</span>
                    <LookPrice product={{ price: p.price, compare_at_price: p.compare }} locale={locale} className={cn("font-bk-display text-[2.1rem] font-black leading-tight text-[#dbe93a]", found.length === 1 ? "lg:text-[5rem]" : "lg:text-[2.8rem]", LEAN, rtl ? "origin-right" : "origin-left")} />
                  </span>
                </StoreLink>
              ))}
            </div>
          )}
          {ask && (
            <div className={cn("px-5 lg:px-16", found.length > 0 && "mt-8 lg:mt-12", rtl ? "text-right" : "text-left")}>
              <a href={`https://wa.me/${ask.number}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={cn("inline-flex min-h-14 items-center gap-2.5 rounded-full px-7 font-bold lg:min-h-16 lg:px-9 lg:text-lg", rtl && "flex-row-reverse", PRESSABLE)} style={{ backgroundColor: GLOW, color: TAR }}>
                <WhatsAppIcon className="h-5 w-5" shadow={false} />
                {ask.label}
              </a>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
