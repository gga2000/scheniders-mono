"use client";

import Image from "next/image";
import { useState } from "react";
import { ageWord, type LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FillPhoto, LookPrice, type SlimProduct } from "../shared";

const CSS = `
.age-digit{transform-origin:50% 100%;transition:transform 320ms cubic-bezier(.3,1.5,.5,1)}
.age[aria-pressed=false] .age-digit{transform:scale(.74)}
.age:active .age-digit{transform:scale(.9) rotate(-3deg)}
@keyframes toy-pop{from{opacity:0;scale:.86}}
.toys-in>*>*{animation:toy-pop 380ms cubic-bezier(.3,1.4,.5,1) both}
.toys-in>:nth-child(2)>*{animation-delay:50ms}.toys-in>:nth-child(3)>*{animation-delay:100ms}.toys-in>:nth-child(4)>*{animation-delay:150ms}
@media (prefers-reduced-motion:reduce){.age-digit{transition:none}.toys-in>*>*{animation:none}}
`;

/** Wide over high of each photographed number, 0 to 9. */
const SHAPE = [0.72, 0.44, 0.67, 0.64, 0.69, 0.64, 0.69, 0.64, 0.67, 0.67];

export function AgeNumeralsClient({ heading, blocks, locale }: { heading: string; blocks: { age: number; products: SlimProduct[] }[]; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  const [picked, setPicked] = useState(Math.min(1, blocks.length - 1));
  const now = blocks[picked] ?? blocks[0];
  return (
    <section data-age-numerals="" className="bg-bk-surface pb-12 pt-14 text-bk-ink lg:pb-24 lg:pt-24">
      <style href="bk-age-numerals" precedence="bk-sections">{CSS}</style>
      <div className="mx-auto max-w-[80rem] lg:px-8">
        {heading && <h2 className="px-5 text-center font-bk-display text-[2.3rem] font-extrabold leading-tight tracking-[-0.01em] lg:text-[4rem]">{heading}</h2>}
        <div className={cn("mx-auto mt-5 grid max-w-3xl auto-cols-fr grid-flow-col px-3 lg:mt-9", rtl && "[direction:rtl]")}>
          {blocks.map((b, i) => (
            <button key={b.age} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)} className="age flex flex-col items-center gap-3 lg:gap-5">
              <span aria-hidden="true" className="age-digit flex h-28 justify-center [direction:ltr] lg:h-52">
                {Array.from(String(b.age), (d, j) => (
                  <Image key={j} src={`/example-products/looks/t3_blocks/n${d}.webp`} alt="" width={Math.round(208 * SHAPE[Number(d)])} height={208} className="h-full w-auto" />
                ))}
              </span>
              <span className={cn("rounded-full px-3.5 py-1.5 text-[0.95rem] font-semibold leading-tight transition-colors duration-bk-base lg:px-6 lg:py-2 lg:text-lg", i === picked ? "bg-bk-ink text-bk-surface" : "text-bk-ink-soft")}>
                {ageWord(b.age, locale)}
              </span>
            </button>
          ))}
        </div>
        <ul key={now.age} className={cn("toys-in hide-scrollbar mt-8 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 lg:mt-14 lg:grid lg:grid-cols-4 lg:gap-6 lg:overflow-visible lg:px-0", rtl && "[direction:rtl]")}>
          {now.products.map((p) => (
            <li key={p.id} className="w-[56vw] max-w-64 shrink-0 snap-start lg:w-auto lg:max-w-none">
              <StoreLink href={p.href} className="group block">
                <span className="relative block aspect-square overflow-hidden rounded-[1.75rem] bg-bk-surface-alt">
                  {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 300px, 56vw" className="transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none" />}
                </span>
                <span className={cn("mt-3 block px-1", rtl ? "text-right" : "text-left")}>
                  <span className="line-clamp-1 text-lg font-bold leading-snug">{p.name}</span>
                  <LookPrice product={{ price: p.price }} locale={locale} className="font-medium" />
                </span>
              </StoreLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
