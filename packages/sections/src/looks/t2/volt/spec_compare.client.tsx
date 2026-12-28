"use client";

import { useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { nameWidth } from "../../../helpers/name-width";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { motionSpeed } from "../../../helpers/motion-speed";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";
import { flow, t2String, type Spec } from "../kit";
import { isCutOut, Pic } from "../pic";
import { areRivals, bothAmounts, type Rival } from "./rivals";

export interface Contender extends Rival {
  id: string;
  name: string;
  image: string;
  href: string;
  amount: string;
  currency: string;
}

/** A category with products to compare, and the two it opens on. */
export interface Kind {
  id: string;
  name: string;
  two: [string, string];
}

type Side = 0 | 1;

/** In ems: a name wider than this takes two lines under its photo on a phone. */
const ONE_LINE = 10;

/** How long each side's bar runs, in percent of the larger amount. */
function barWidths(a: Spec | undefined, b: Spec | undefined): number[] | null {
  const both = bothAmounts(a, b);
  return both && both.map((n) => Math.max(4, (n / Math.max(...both)) * 100));
}

export function SpecCompareClient({
  contenders,
  start,
  kinds,
  anyTwo,
  firstStays,
  heading,
  sub,
  locale,
}: {
  contenders: Contender[];
  start: [string, string];
  /** What the shop has several of: phones, headsets. */
  kinds: Kind[];
  /** The merchant chose the products: every one of them can stand against any other. */
  anyTwo: boolean;
  /** The first one is what the page is about: only the other changes. */
  firstStays: boolean;
  heading: string;
  sub: string;
  locale: LocaleCode;
}) {
  const [ids, setIds] = useState(start);
  const find = (id: string) => contenders.find((c) => c.id === id) ?? contenders[0];
  const pair: [Contender, Contender] = [find(ids[0]), find(ids[1])];

  // The buttons stay where they are under the finger, whatever name comes next.
  const roomForTwo = contenders.some((c) => nameWidth(c.name) > ONE_LINE);

  /** What can stand on one side: the other side's own kind. */
  const choices = (side: Side) => {
    if (firstStays && side === 0) return [];
    const other = pair[side === 0 ? 1 : 0];
    return contenders.filter((c) => c.id !== other.id && (anyTwo || c.id === ids[side] || areRivals(c, other)));
  };
  const step = (side: Side) => {
    const list = choices(side);
    const next = list[(list.findIndex((c) => c.id === ids[side]) + 1) % list.length].id;
    setIds(side === 0 ? [next, ids[1]] : [ids[0], next]);
  };

  // Shared facts first, so the rows that can be compared lead.
  const keys = [...new Set([...pair[0].specs, ...pair[1].specs].map((s) => s.key))];
  const rows = keys
    .map((key) => {
      const a = pair[0].specs.find((s) => s.key === key);
      const b = pair[1].specs.find((s) => s.key === key);
      return { key, label: (a ?? b)?.label ?? key, cells: [a, b] as const, both: Boolean(a && b) };
    })
    .sort((x, y) => Number(y.both) - Number(x.both))
    .slice(0, 8);

  return (
    <section id="compare" className={cn("scroll-mt-20 px-2 py-1.5 lg:px-4 lg:py-2", flow(locale))}>
      <div className="mx-auto max-w-[92rem] overflow-hidden rounded-[28px] bg-bk-surface-alt lg:grid lg:grid-cols-[1fr_1.7fr]">
        <div className="p-5 pb-2 pt-7 lg:flex lg:flex-col lg:justify-between lg:bg-bk-ink lg:p-12 lg:text-bk-surface">
          <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[34px] font-bold leading-[1.25] lg:text-[84px]">
            {heading}
          </h2>
          <div>
            {sub && (
              <p data-i18n-field="subheading_i18n" className="mt-1 text-balance font-bk-body text-[15px] text-bk-ink-soft lg:text-[22px] lg:text-bk-surface">
                {sub}
              </p>
            )}
            {kinds.length > 1 && (
              <div className="-mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:mt-8 lg:flex-wrap lg:gap-2 lg:px-0">
                {kinds.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    aria-pressed={pair[0].kind === k.id}
                    onClick={(e) => {
                      setIds(k.two);
                      e.currentTarget.scrollIntoView({ block: "nearest", inline: "center", behavior: motionSpeed() ? "smooth" : "auto" });
                    }}
                    className={cn(
                      "min-h-11 shrink-0 whitespace-nowrap rounded-full px-5 font-bk-body text-[15px] font-semibold transition-colors duration-bk-fast motion-reduce:transition-none lg:min-h-[52px] lg:px-7 lg:text-[18px]",
                      pair[0].kind === k.id
                        ? "bg-bk-ink text-bk-surface lg:bg-[color:var(--bk-button-on-ink)] lg:text-[color:var(--bk-words-on-ink-button)]"
                        : "bg-bk-surface text-bk-ink lg:bg-bk-surface/10 lg:text-bk-surface",
                    )}
                  >
                    {k.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="lg:p-8">
          <div className="grid grid-cols-2">
            {pair.map((c, i) => {
              const side: Side = i === 0 ? 0 : 1;
              return (
                <div key={side} className="flex flex-col p-4">
                  <StoreLink href={c.href} className="flex flex-1 flex-col">
                    <span key={c.id} className="relative block aspect-square overflow-hidden rounded-[20px] motion-safe:animate-[volt-in_.45s_cubic-bezier(.2,.8,.2,1)_both] lg:aspect-[4/3]">
                      <Pic src={c.image} alt="" sizes="(max-width:1024px) 45vw, 28vw" className={cn(isCutOut(c.image) && "p-1")} />
                    </span>
                    <span className={cn("mt-3 line-clamp-2 text-balance font-bk-body text-[14px] font-medium leading-[1.5] lg:text-base", roomForTwo && "min-h-[3em]")}>{c.name}</span>
                  </StoreLink>
                  <div className="mt-1 flex min-h-11 items-center gap-1">
                    <p className="min-w-0 flex-1 [container-type:inline-size]">
                      <span className="block whitespace-nowrap font-bk-display text-[length:min(22px,calc((100cqi_-_8px_-_11px*var(--unit))/var(--ems)))] font-bold leading-tight lg:text-[length:min(32px,calc((100cqi_-_8px_-_11px*var(--unit))/var(--ems)))]" style={{ "--ems": (nameWidth(c.amount) * 1.2).toFixed(2), "--unit": nameWidth(c.currency) } as CSSProperties}>
                        <bdi>{c.amount}</bdi> <span className="font-bk-body text-[11px] font-medium text-bk-ink-soft">{c.currency}</span>
                      </span>
                    </p>
                    {choices(side).length > 1 && (
                      <button
                        type="button"
                        onClick={() => step(side)}
                        aria-label={`${t2String("next", locale)}: ${c.name}`}
                        className="group grid h-11 w-11 shrink-0 place-items-center rounded-full bg-bk-ink text-bk-surface"
                      >
                        <T2Icon name="swap" className="h-[18px] w-[18px] transition-transform duration-300 group-hover:rotate-180 group-active:rotate-180 motion-reduce:transition-none" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {/* Face to face: both numbers of a fact meet in the middle, and their bars run from there to their own product's side. */}
          <dl aria-live="polite" className="grid grid-cols-[1fr_auto_1fr] gap-x-3 gap-y-[18px] px-4 pb-7 pt-5 lg:gap-x-6 lg:gap-y-7 lg:pb-4 lg:pt-8">
            {rows.map((r) => {
              const bars = barWidths(...r.cells);
              return (
                <div key={r.key} className="col-span-3 grid grid-cols-[1fr_auto_1fr] items-baseline gap-x-3 supports-[grid-template-columns:subgrid]:grid-cols-subgrid lg:gap-x-6">
                  <dt className="order-2 max-w-[6.5rem] text-center font-bk-body text-[13px] text-bk-ink-soft lg:max-w-[12rem] lg:text-[16px]">{r.label}</dt>
                  {r.cells.map((s, i) => (
                    <dd key={i} className={cn("min-w-0 font-bk-display text-[16px] font-bold leading-[1.5] lg:text-[24px]", i === 0 ? "order-1" : "order-3", (i === 0) === readsRtl(locale) ? "text-left" : "text-right", !s && "opacity-30")}>
                      <bdi>{s?.value ?? "–"}</bdi>
                    </dd>
                  ))}
                  {bars && (
                    <span aria-hidden="true" className="order-4 col-span-3 mt-1.5 grid grid-cols-2 gap-[3px] lg:mt-2.5">
                      {bars.map((width, i) => (
                        <span key={i} className={cn("flex h-2.5 overflow-hidden bg-bk-ink/10 lg:h-4", i === 0 ? "justify-end rounded-s-full" : "rounded-e-full")}>
                          <span className={cn("vt-bar h-full transition-[width] duration-500 ease-out motion-reduce:transition-none", i === 0 ? "rounded-s-full bg-bk-primary" : "rounded-e-full bg-bk-ink")} style={{ width: `${width}%` }} />
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              );
            })}
          </dl>
        </div>
      </div>
    </section>
  );
}
