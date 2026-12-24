"use client";

import { useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, type SlimProduct } from "../shared";

interface Stage {
  label: string;
  href: string;
  products: SlimProduct[];
}

const CSS = `
.tape{background:url(/example-products/looks/t3_quilt/tape.webp) 0 0/auto 100% repeat-x}
@media (max-width:1023px){.stage-in>:first-child:nth-last-child(odd){grid-column:span 2}.stage-in>:first-child:nth-last-child(odd) .stage-photo{aspect-ratio:3/2}}
@keyframes stage-in{from{opacity:0;translate:0 14px}}
.stage-in>*{animation:stage-in 420ms cubic-bezier(.2,.8,.3,1) both}
.stage-in>:nth-child(2){animation-delay:60ms}.stage-in>:nth-child(3){animation-delay:120ms}.stage-in>:nth-child(4){animation-delay:180ms}
@media (prefers-reduced-motion:reduce){.stage-in>*{animation:none}}
`;

export function StageTapeClient({ heading, stages, locale }: { heading: string; stages: Stage[]; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const stage = stages[active] ?? stages[0];

  /** The stage whose mark is nearest the needle. */
  const settle = () => {
    const el = track.current;
    if (!el) return;
    const mid = el.getBoundingClientRect().left + el.clientWidth / 2;
    let best = 0;
    let gap = Infinity;
    Array.from(el.querySelectorAll("button")).forEach((b, i) => {
      const r = b.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - mid);
      if (d < gap) {
        gap = d;
        best = i;
      }
    });
    setActive(best);
  };
  const pull = (i: number) => {
    const el = track.current;
    const b = el?.querySelectorAll("button")[i];
    if (!el || !b) return;
    const r = b.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    el.scrollBy({ left: r.left + r.width / 2 - (box.left + box.width / 2), behavior: "smooth" });
  };

  return (
    <section className="overflow-hidden bg-bk-surface pb-12 pt-14 text-bk-ink lg:pb-20 lg:pt-24">
      <style href="bk-stage-tape" precedence="bk-sections">{CSS}</style>
      {heading && <h2 className="px-6 pb-7 text-center font-bk-display text-[2.2rem] font-bold leading-[1.35] text-balance lg:pb-10 lg:text-[3.4rem]">{heading}</h2>}
      <div className="relative">
        <div ref={track} onScroll={settle} className={cn("hide-scrollbar flex snap-x snap-mandatory overflow-x-auto", rtl && "[direction:rtl]")}>
          <div className="tape flex h-[6.5rem] shrink-0 px-[calc(50vw-4.5rem)] lg:h-32 lg:px-[calc(50vw-6.5rem)]">
            {stages.map((s, i) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={i === active}
                onClick={() => pull(i)}
                className={cn(
                  "flex w-36 shrink-0 snap-center items-start justify-center pt-3 text-[1.1rem] font-semibold leading-tight text-[#1f2b4d] transition-opacity duration-bk-base lg:w-52 lg:pt-4 lg:text-[1.35rem]",
                  i === active ? "font-bold" : "opacity-60",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        {/* The mark the tape is read at. */}
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-1/2 top-[52%] w-1 -translate-x-1/2 rounded-full bg-bk-primary" />
      </div>
      <div className="mx-auto max-w-[80rem] px-4 lg:px-8">
        <ul key={active} className={cn("stage-in mt-8 grid grid-cols-2 gap-x-3 gap-y-6 lg:mt-12 lg:flex lg:justify-center lg:gap-x-6", rtl && "[direction:rtl]")}>
          {stage.products.map((p) => (
            <li key={p.id} className="lg:w-72">
              <StoreLink href={p.href} className="group block">
                <span className="stage-photo relative block aspect-square overflow-hidden rounded-xl bg-bk-surface-alt">
                  {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 300px, 100vw" className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />}
                </span>
                <span className={cn("mt-3 block", rtl ? "text-right" : "text-left")}>
                  <span className="block font-semibold leading-snug">{p.name}</span>
                  <LookPrice product={{ price: p.price, compare_at_price: p.compare ?? undefined }} locale={locale} className="mt-0.5" />
                </span>
              </StoreLink>
            </li>
          ))}
        </ul>
        <div className="mt-6 text-center">
          <StoreLink href={stage.href} className="inline-flex min-h-11 items-center font-semibold text-bk-primary underline decoration-1 underline-offset-8">
            {say(locale, `كل شي: ${stage.label}`, `Everything: ${stage.label}`)}
          </StoreLink>
        </div>
      </div>
    </section>
  );
}
