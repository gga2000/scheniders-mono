"use client";

import { useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, type SlimProduct } from "../shared";
import { FABRIC_CSS } from "./fabric";

interface Stage {
  label: string;
  href: string;
  products: SlimProduct[];
}

const CSS = `${FABRIC_CSS}
.tape{background-color:#f1d58a;background-image:linear-gradient(90deg,#1f2b4d 2px,transparent 2px),linear-gradient(90deg,#1f2b4d 1.5px,transparent 1.5px);background-size:5rem 1.9rem,1rem 1rem;background-repeat:repeat-x;background-position:0 0}
@keyframes patch-in{from{opacity:0;transform:translateY(14px)}}
.stage-in>*{animation:patch-in 420ms cubic-bezier(.2,.8,.3,1) both}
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
    <section className="overflow-hidden bg-bk-surface pb-14 pt-14 text-bk-ink lg:pb-24 lg:pt-24">
      <style href="bk-stage-tape" precedence="bk-sections">{CSS}</style>
      {heading && (
        <h2 className={cn("mx-auto max-w-6xl px-6 pb-6 font-bk-display text-[2.6rem] font-bold leading-[1.35] lg:px-8 lg:text-6xl", rtl ? "text-right" : "text-left")}>{heading}</h2>
      )}
      <div className="relative">
        <div ref={track} onScroll={settle} className={cn("hide-scrollbar flex snap-x snap-mandatory overflow-x-auto shadow-[0_10px_22px_-10px_rgb(31_43_77/0.45)]", rtl && "[direction:rtl]")}>
          <div className="tape flex shrink-0 px-[calc(50vw-5rem)]">
            {stages.map((s, i) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={i === active}
                onClick={() => pull(i)}
                className={cn("flex h-28 w-40 shrink-0 snap-center items-end justify-center pb-4 font-bk-display text-[1.7rem] font-bold leading-tight transition-[scale,opacity] duration-bk-base lg:w-60 lg:text-4xl", i === active ? "scale-110" : "opacity-55")}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        {/* The needle the tape is read at. */}
        <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[-0.6rem] h-12 w-[5px] -translate-x-1/2 rounded-full bg-bk-primary shadow-[0_2px_5px_rgb(31_43_77/0.4)]" />
      </div>
      <div className="mx-auto max-w-6xl lg:px-8">
        <ul key={active} className={cn("stage-in mt-8 grid grid-cols-2 lg:grid-cols-4", rtl && "[direction:rtl]")}>
          {stage.products.map((p) => (
            <li key={p.id}>
              <StoreLink href={p.href} className="group block">
                <span className="patch relative block aspect-square overflow-hidden bg-bk-surface-alt">
                  {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 280px, 50vw" className="transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none" />}
                </span>
                <span className={cn("block px-4 pb-6 pt-2.5", rtl ? "text-right" : "text-left")}>
                  <span className="block font-semibold leading-snug">{p.name}</span>
                  <LookPrice product={{ price: p.price, compare_at_price: p.compare ?? undefined }} locale={locale} />
                </span>
              </StoreLink>
            </li>
          ))}
          {stage.products.length % 2 === 1 && <li aria-hidden="true" className="patch print-gingham aspect-square lg:hidden" />}
        </ul>
        <div className={cn("px-4 lg:px-0", rtl ? "text-right" : "text-left")}>
          <StoreLink href={stage.href} className="inline-flex min-h-11 items-center font-semibold underline decoration-dashed decoration-2 underline-offset-8">
            {say(locale, `كل شي: ${stage.label}`, `Everything: ${stage.label}`)}
          </StoreLink>
        </div>
      </div>
    </section>
  );
}
