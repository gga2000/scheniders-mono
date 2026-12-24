"use client";

import { useRef, type PointerEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FillPhoto } from "../shared";

const CSS = `
@property --lx{syntax:"<percentage>";inherits:true;initial-value:70%}
@property --ly{syntax:"<percentage>";inherits:true;initial-value:25%}
@keyframes lamp-drift{0%{--lx:72%;--ly:24%}25%{--lx:26%;--ly:30%}50%{--lx:28%;--ly:76%}75%{--lx:74%;--ly:72%}100%{--lx:72%;--ly:24%}}
.lamp{animation:lamp-drift 16s ease-in-out infinite}
.lamp[data-held]{animation:none}
.lamp-dark{background:radial-gradient(circle clamp(11rem,56vw,24rem) at var(--lx) var(--ly),transparent 0,rgb(18 3 4/.2) 50%,rgb(18 3 4/.74) 100%)}
@media (prefers-reduced-motion:reduce){.lamp{animation:none}.lamp-dark{background:rgb(18 3 4/.35)}}
`;

export function TorchNotesClient({
  heading,
  sub,
  items,
  locale,
}: {
  heading: string;
  sub: string;
  items: { label: string; image: string; href: string }[];
  locale: LocaleCode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rtl = readsRtl(locale);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.dataset.held = "";
    el.style.setProperty("--lx", `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty("--ly", `${((e.clientY - r.top) / r.height) * 100}%`);
  };
  // The last of an odd count takes the whole row on a phone.
  const tile = "aspect-[3/4] lg:aspect-auto lg:h-[28vw] last:odd:col-span-2 last:odd:aspect-[3/2] lg:last:odd:col-span-1 lg:last:odd:aspect-auto";
  return (
    <section className="bg-bk-secondary pt-14 text-[#fbece1] lg:pt-24">
      <style href="bk-torch-notes" precedence="bk-sections">{CSS}</style>
      <div className={cn("mx-auto max-w-6xl px-5 pb-7 lg:px-8", rtl ? "text-right" : "text-left")}>
        <h2 className="font-bk-display text-[2.7rem] font-bold leading-[1.25] text-balance lg:text-6xl lg:leading-[1.25]">{heading}</h2>
        {sub && <p className="mt-1 opacity-75">{sub}</p>}
      </div>
      <div ref={ref} onPointerMove={move} onPointerDown={move} className="lamp relative">
        <ul className={cn("grid grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none", rtl && "[direction:rtl]")}>
          {items.map((it) => (
            <li key={it.label} className={cn("relative overflow-hidden", tile)}>
              <FillPhoto src={it.image} sizes="(min-width:1024px) 25vw, 50vw" />
            </li>
          ))}
        </ul>
        <div aria-hidden="true" className="lamp-dark absolute inset-0" />
        <ul className={cn("absolute inset-0 grid grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none", rtl && "[direction:rtl]")}>
          {items.map((it) => (
            <li key={it.label} className={tile}>
              <StoreLink href={it.href} className={cn("flex h-full items-end p-4 lg:p-6", rtl ? "text-right" : "text-left")}>
                <span className="font-bk-display text-4xl font-bold leading-tight lg:text-6xl">{it.label}</span>
              </StoreLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
