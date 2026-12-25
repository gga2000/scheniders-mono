"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, type SlimProduct } from "../../t3/shared";
import { PAINT, PHOTOS, plaster, WINE } from "./wall";

type Light = "sun" | "window" | "shade";

/** What each light does: the front of the ledge, the shadow of a print, and
 *  the words, dark in full sun and light in the shade. */
const LIGHTS: Record<Light, { ledge: string; ink: string; shadow: string }> = {
  sun: { ledge: "#ff5584", ink: WINE, shadow: "drop-shadow(14px 9px 0 rgb(140 10 62 / .7))" },
  window: { ledge: "#cc2d56", ink: PAINT, shadow: "drop-shadow(12px 8px 4px rgb(70 2 32 / .75))" },
  shade: { ledge: "#94223c", ink: PAINT, shadow: "drop-shadow(5px 7px 9px rgb(40 0 16 / .7))" },
};

// The prints stand on the ledge of a photo that fills its box from the
// bottom: `--ledge` is how far above the box's foot that is.
const CSS = `
.light-spots{--wall:39rem;--ledge:calc(var(--wall)*.105);--print:41vw}
@media (min-width:640px){.light-spots{--print:13rem}}
@media (min-width:1024px){.light-spots{--wall:max(46rem,54vw);--ledge:max(calc(var(--wall)*.105),7.9vw);--print:min(17vw,19rem)}.light-spots[data-few]{--print:min(22vw,26rem)}}
.light-spots[data-bare]{--wall:23rem}
@media (min-width:1024px){.light-spots[data-bare]{--wall:34rem}}
.light-prints{margin-top:calc(-1*(var(--print)*1.25 + 1.25rem + var(--ledge)))}
.light-print{animation:light-stand 520ms cubic-bezier(.2,.9,.3,1.1) backwards}
@keyframes light-stand{from{opacity:0;transform:translateY(26px) rotate(3deg)}}
@media (prefers-reduced-motion:reduce){.light-print{animation:none}}
`;

export function LightSpotsClient({
  heading,
  spots,
  ask,
  locale,
}: {
  heading: string;
  spots: { id: Light; word: string; products: SlimProduct[] }[];
  ask: { label: string; href: string } | null;
  locale: LocaleCode;
}) {
  const [at, setAt] = useState(() => Math.max(0, spots.findIndex((s) => s.products.length > 0)));
  const spot = spots[at] ?? spots[0];
  const rtl = readsRtl(locale);
  const { ledge, ink, shadow } = LIGHTS[spot.id];
  const bare = spots.every((s) => s.products.length === 0);
  return (
    <section data-light-spots="" data-few={spot.products.length < 3 ? "" : undefined} data-bare={bare ? "" : undefined} className="light-spots relative overflow-hidden transition-colors duration-700" style={{ ...plaster(ledge), color: ink }}>
      <style href="bk-light-spots" precedence="bk-sections">{CSS}</style>
      <div className="relative h-[var(--wall)]">
        {spots.map((s) => (
          <FillPhoto
            key={s.id}
            src={`${PHOTOS}/light-${s.id}.webp`}
            sizes="(min-width:1024px) 100vw, 210vw"
            className={cn("object-bottom transition-opacity duration-700 motion-reduce:transition-none", s.id !== spot.id && "opacity-0")}
          />
        ))}
        {/* Over the prints, which on a computer reach up beside the words. */}
        <div className={cn("pointer-events-none relative z-10 px-5 pt-12 [&>*]:pointer-events-auto lg:flex lg:flex-col lg:px-16 lg:pt-20", rtl ? "text-right lg:items-end" : "text-left lg:items-start")}>
          <h2 className="font-bk-display text-[3.4rem] font-bold leading-[1.15] text-balance lg:text-[6.5rem]">{heading}</h2>
          <div className={cn("-mx-2 mt-5 flex flex-wrap items-center gap-1 lg:mt-9 lg:gap-3", rtl && "flex-row-reverse")}>
            {spots.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === spot.id}
                onClick={() => setAt(i)}
                className={cn(
                  "min-h-14 whitespace-nowrap rounded-full px-[min(1.1rem,4.2vw)] font-bk-display text-[min(1.5rem,6.4vw)] font-bold leading-none transition-colors duration-300 lg:min-h-20 lg:px-9 lg:text-[2.4rem]",
                  s.id === spot.id && "bg-[#fff4ea] text-[#43081f]",
                  PRESSABLE,
                )}
              >
                {s.word}
              </button>
            ))}
          </div>
        </div>
      </div>

      {spot.products.length > 0 && (
        <div className={cn("light-prints relative flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-px-5 px-5 pb-4 pt-6 [scrollbar-width:none] lg:justify-end lg:gap-12 lg:px-16", rtl && "[direction:rtl]")}>
          {spot.products.map((p, i) => (
            <StoreLink key={`${spot.id}-${p.id}`} href={p.href} style={{ animationDelay: `${i * 80}ms` }} className={cn("light-print group block w-[var(--print)] shrink-0 snap-start", rtl ? "text-right" : "text-left", PRESSABLE)}>
              <span className={cn("block transition-[filter] duration-700", i % 2 ? "rotate-[1.4deg]" : "-rotate-[1.6deg]")} style={{ filter: shadow }}>
                <span className="block bg-[#fffaf4] p-2.5">
                  <span className="relative block aspect-[4/5] overflow-hidden bg-[#e9d9d2]">
                    {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 300px, 45vw" className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />}
                  </span>
                </span>
              </span>
              <span className="mt-6 block font-semibold leading-snug lg:mt-10 lg:text-xl">{p.name}</span>
              <LookPrice product={{ price: p.price, compare_at_price: p.compare }} locale={locale} className="mt-0.5 font-bk-display text-[1.45rem] font-bold leading-tight lg:text-[2rem]" />
            </StoreLink>
          ))}
        </div>
      )}

      {ask && (
        <div className={cn("relative px-5 pb-12 pt-5 lg:px-16 lg:pb-20", rtl ? "text-right" : "text-left")}>
          <a href={ask.href} target="_blank" rel="noopener noreferrer" className={cn("inline-flex min-h-14 items-center gap-2.5 rounded-full bg-[#43081f] px-7 font-semibold text-[#fff4ea] lg:min-h-16 lg:px-9 lg:text-lg", rtl && "flex-row-reverse", PRESSABLE)}>
            <WhatsAppIcon className="h-5 w-5" shadow={false} />
            {ask.label}
          </a>
        </div>
      )}
    </section>
  );
}
