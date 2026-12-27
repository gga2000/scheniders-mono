"use client";

import { useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { ScenePhoto, type SlimProduct } from "../../t3/shared";
import { CAIRO, titleLeading, titleType } from "../title";
import { NowPlaying } from "./now_playing";

/** The silence opens from the headphones: 50% across, 57% down the tall
 *  photo; in the middle of the wide one too. */
const CSS = `
@property --hush{syntax:"<percentage>";inherits:true;initial-value:0%}
.street{--hush:0%;transition:--hush 1500ms cubic-bezier(.45,.05,.2,1)}
.street[data-quiet]{--hush:150%}
.street-quiet{-webkit-mask-image:radial-gradient(circle farthest-corner at 50% 57%,#000 calc(var(--hush) - 9%),transparent var(--hush));mask-image:radial-gradient(circle farthest-corner at 50% 57%,#000 calc(var(--hush) - 9%),transparent var(--hush))}
.street-loud{animation:street-loud 130ms linear infinite alternate}
.street[data-quiet] .street-loud{animation-play-state:paused}
.street-word{transition:opacity 500ms,scale 700ms cubic-bezier(.2,.9,.25,1)}
.street-bar{height:calc(var(--tall)*1%);transition:height 900ms cubic-bezier(.3,0,.1,1);animation:street-bar calc(var(--fast)*1ms) ease-in-out infinite alternate}
.street[data-quiet] .street-bar{height:5%;animation:none}
.street-buy{transition:opacity 500ms 700ms,translate 600ms 700ms cubic-bezier(.2,.9,.25,1)}
.street:not([data-quiet]) .street-buy{opacity:0;translate:0 1.2rem;visibility:hidden;transition-delay:0ms}
@keyframes street-loud{from{translate:-1.5px 0}to{translate:1.5px .5px}}
@keyframes street-bar{from{scale:1 1}to{scale:1 .35}}
@media (prefers-reduced-motion:reduce){.street,.street-word,.street-bar,.street-buy{transition:none}.street-loud,.street-bar{animation:none}}
`;

/** The line of noise: how tall each bar is, and how fast it moves. The same
 *  every time, so the server and the browser draw the same one. */
const NOISE = Array.from({ length: 44 }, (_, i) => {
  const wild = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  const hill = Math.sin(((i + 0.5) / 44) * Math.PI);
  return { tall: Math.round(18 + 82 * wild * (0.35 + 0.65 * hill)), fast: 140 + Math.round(((wild * 7.3) % 1) * 190) };
});

export function QuietStreetClient({ loud, hush, label, products, locale }: { loud: string; hush: string; label: string; products: SlimProduct[]; locale: LocaleCode }) {
  const [quiet, setQuiet] = useState(false);
  const rtl = readsRtl(locale);
  const size = (text: string) =>
    ({
      "--leading": titleLeading(text, 1.15),
      "--phone": titleType(text, { wide: "90vw", high: "8.5rem", leading: 1.15 }, CAIRO),
      "--wide": titleType(text, { wide: "min(38vw,42rem)", high: "min(24rem,42svh)", leading: 1.15 }, CAIRO),
    }) as CSSProperties;
  const word = cn("street-word col-start-1 row-start-1 text-balance font-bk-display text-[length:clamp(3rem,var(--phone),7rem)] font-black leading-[var(--leading)] lg:max-w-[min(38vw,42rem)] lg:text-[length:var(--wide)]", rtl && "lg:ml-auto");
  return (
    <section data-quiet-street="" className="bg-[#3a0201] text-[#fff4ef]">
      <style href="bk-quiet-street" precedence="bk-sections">{CSS}</style>
      <div data-quiet={quiet ? "" : undefined} className="street relative flex h-[max(38rem,min(100svh,58rem))] flex-col overflow-hidden lg:h-[max(36rem,min(100svh,60rem))]">
        <div aria-hidden="true" className="street-loud absolute -inset-1">
          <ScenePhoto src="/example-products/looks/t8_sammia/street.webp" wide="/example-products/looks/t8_sammia/street-wide.webp" className="object-[50%_57%]" />
        </div>
        <div aria-hidden="true" className="street-quiet absolute -inset-1">
          <ScenePhoto src="/example-products/looks/t8_sammia/street-quiet.webp" wide="/example-products/looks/t8_sammia/street-quiet-wide.webp" className="object-[50%_57%]" />
        </div>
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(transparent,rgb(30_0_0/.72))]" />

        <h2 aria-live="polite" className={cn("relative grid px-5 pt-10 text-center lg:absolute lg:top-1/2 lg:w-[44%] lg:-translate-y-[60%] lg:p-0", rtl ? "lg:right-[max(3rem,calc(50%-43rem))] lg:[text-align:right]" : "lg:left-[max(3rem,calc(50%-43rem))] lg:[text-align:left]")}>
          <span dir="auto" aria-hidden={quiet} className={cn(word, quiet && "scale-75 opacity-0")} style={size(loud)}>{loud}</span>
          <span dir="auto" aria-hidden={!quiet} className={cn(word, !quiet && "scale-125 opacity-0")} style={size(hush)}>{hush}</span>
        </h2>

        <div className="relative mt-auto flex flex-col gap-4 px-3 pb-3 lg:mx-auto lg:w-full lg:max-w-[92rem] lg:flex-row lg:items-end lg:gap-10 lg:px-12 lg:pb-12">
          <div className={cn("flex items-center gap-4 px-2 lg:order-2 lg:flex-1 lg:gap-8 lg:p-0", rtl && "flex-row-reverse")}>
            <button type="button" role="switch" aria-checked={quiet} onClick={() => setQuiet(!quiet)} className={cn("flex min-h-14 shrink-0 items-center gap-3 text-lg font-bold lg:text-2xl", rtl && "flex-row-reverse")}>
              <span aria-hidden="true" className={cn("relative h-11 w-[5.2rem] rounded-full transition-colors duration-500 lg:h-14 lg:w-28", quiet ? "bg-[#fff4ef]" : "bg-black/45 ring-2 ring-inset ring-white/70")}>
                <span className={cn("absolute left-1 top-1 h-9 w-9 rounded-full transition-[translate,background-color] duration-500 lg:h-12 lg:w-12", quiet ? "translate-x-[2.7rem] bg-[#b50a05] lg:translate-x-[3.5rem]" : "bg-[#fff4ef]")} />
              </span>
              {label}
            </button>
            <span aria-hidden="true" className="flex h-14 min-w-0 flex-1 items-center justify-between lg:h-24">
              {NOISE.map((bar, i) => (
                <span key={i} className={cn("street-bar w-[2px] shrink-0 rounded-full bg-[#fff4ef] lg:w-1", i % 2 === 1 && "max-sm:hidden")} style={{ "--tall": bar.tall, "--fast": bar.fast } as CSSProperties} />
              ))}
            </span>
          </div>
          {products.length > 0 && (
            <div inert={!quiet} className="street-buy flex flex-col gap-2 lg:order-1 lg:w-[25rem]">
              {products.map((p) => (
                <NowPlaying key={p.id} product={p} button={null} locale={locale} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
