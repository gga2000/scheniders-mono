"use client";

import { useState } from "react";
import { ageWord, type LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FillPhoto, LookPrice, type SlimProduct } from "../shared";
import { paintAt } from "./paint";

const CSS = `
.age-block{transition:translate 140ms ease,box-shadow 140ms ease}
@keyframes toy-pop{from{opacity:0;scale:.7;rotate:-6deg}60%{scale:1.05}}
.toys-in>*{animation:toy-pop 420ms cubic-bezier(.3,1.4,.5,1) both}
.toys-in>:nth-child(2){animation-delay:50ms}.toys-in>:nth-child(3){animation-delay:100ms}.toys-in>:nth-child(4){animation-delay:150ms}.toys-in>:nth-child(n+5){animation-delay:200ms}
@media (prefers-reduced-motion:reduce){.age-block{transition:none}.toys-in>*{animation:none}}
`;

export function AgeNumeralsClient({ heading, blocks, locale }: { heading: string; blocks: { age: number; products: SlimProduct[] }[]; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  const [picked, setPicked] = useState(Math.min(1, blocks.length - 1));
  const now = blocks[picked] ?? blocks[0];
  return (
    <section className="bg-bk-surface pb-12 pt-12 text-bk-ink lg:pb-24 lg:pt-20">
      <style href="bk-age-numerals" precedence="bk-sections">{CSS}</style>
      <div className="mx-auto max-w-6xl lg:px-8">
        {heading && <h2 className={cn("px-5 pb-5 font-bk-display text-[3.6rem] font-extrabold leading-none tracking-tight lg:px-0 lg:pb-9 lg:text-8xl", rtl ? "text-right" : "text-left")}>{heading}</h2>}
        <div className={cn("grid grid-flow-col auto-cols-fr gap-2.5 px-4 pb-4 lg:gap-6 lg:px-0", rtl && "[direction:rtl]")}>
          {blocks.map((b, i) => {
            const paint = paintAt(i);
            const on = i === picked;
            return (
              <button
                key={b.age}
                type="button"
                aria-pressed={on}
                aria-label={ageWord(b.age, locale)}
                onClick={() => setPicked(i)}
                className="age-block flex aspect-[4/5] flex-col items-center justify-center rounded-2xl lg:aspect-[5/4] lg:rounded-[2rem]"
                style={{ backgroundColor: paint.face, color: paint.ink, translate: on ? "0 11px" : "0 0", boxShadow: on ? `0 2px 0 ${paint.side}, inset 0 5px 10px rgb(0 0 0 / .28)` : `0 13px 0 ${paint.side}` }}
              >
                <span className="font-bk-display text-[clamp(3.8rem,20vw,5.4rem)] font-extrabold leading-[0.95] tabular-nums lg:text-[10rem]">{b.age}</span>
                <span className="-mt-1 text-sm font-semibold lg:text-xl">{ageWord(b.age, locale).replace(/^\d+\s*/, "")}</span>
              </button>
            );
          })}
        </div>
        <ul key={now.age} className={cn("toys-in hide-scrollbar mt-6 flex snap-x gap-3 overflow-x-auto px-4 pb-3 lg:grid lg:grid-cols-6 lg:gap-5 lg:overflow-visible lg:px-0", rtl && "[direction:rtl]")}>
          {now.products.map((p) => (
            <li key={p.id} className="w-[38vw] max-w-44 shrink-0 snap-start lg:w-auto lg:max-w-none">
              <StoreLink href={p.href} className="group block">
                <span className="relative block aspect-square overflow-hidden rounded-2xl bg-bk-surface-alt">
                  {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 180px, 38vw" className="transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none" />}
                </span>
                <span className={cn("mt-2 block px-1", rtl ? "text-right" : "text-left")}>
                  <span className="line-clamp-1 font-semibold">{p.name}</span>
                  <LookPrice product={{ price: p.price }} locale={locale} className="font-bold" />
                </span>
              </StoreLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
