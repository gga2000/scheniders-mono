"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";
import { flow, t2String, writtenAmount, type Spec } from "../kit";
import { Pic } from "../pic";

export interface Contender {
  id: string;
  name: string;
  image: string;
  href: string;
  amount: string;
  currency: string;
  specs: Spec[];
}

type Side = 0 | 1;

/** How long each side's bar runs, in percent of the larger amount; null when
 *  the two are not amounts of the same unit. */
function barWidths(a: Spec | undefined, b: Spec | undefined): [number, number] | null {
  if (!a || !b) return null;
  const x = a.amount ?? writtenAmount(a.value);
  const y = b.amount ?? writtenAmount(b.value);
  if (!x || !y || x.unit !== y.unit || Math.max(x.number, y.number) <= 0) return null;
  const top = Math.max(x.number, y.number);
  return [Math.max(4, (x.number / top) * 100), Math.max(4, (y.number / top) * 100)];
}

export function SpecCompareClient({
  contenders,
  start,
  heading,
  sub,
  locale,
}: {
  contenders: Contender[];
  start: [string, string];
  heading: string;
  sub: string;
  locale: LocaleCode;
}) {
  const [ids, setIds] = useState(start);
  const find = (id: string) => contenders.find((c) => c.id === id) ?? contenders[0];
  const pair: [Contender, Contender] = [find(ids[0]), find(ids[1])];

  /** The next product for one side, stepping over the other side's. */
  const step = (side: Side) => {
    const other = ids[side === 0 ? 1 : 0];
    const at = contenders.findIndex((c) => c.id === ids[side]);
    for (let k = 1; k <= contenders.length; k++) {
      const next = contenders[(at + k) % contenders.length];
      if (next.id === other) continue;
      setIds(side === 0 ? [next.id, ids[1]] : [ids[0], next.id]);
      return;
    }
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
    <section className={cn("px-2 py-1.5 lg:px-4 lg:py-2", flow(locale))}>
      <div className="mx-auto max-w-[92rem] overflow-hidden rounded-[28px] bg-bk-surface-alt lg:grid lg:grid-cols-[1fr_1.7fr]">
        <div className="p-5 pb-2 pt-7 lg:flex lg:flex-col lg:justify-between lg:bg-bk-ink lg:p-12 lg:text-bk-surface">
          <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[34px] font-bold leading-[1.25] lg:text-[84px]">
            {heading}
          </h2>
          {sub && (
            <p data-i18n-field="subheading_i18n" className="mt-1 font-bk-body text-[15px] text-bk-ink-soft lg:text-[22px] lg:text-bk-surface">
              {sub}
            </p>
          )}
        </div>
        <div className="lg:p-8">
          <div className="grid grid-cols-2">
            {pair.map((c, i) => (
              <div key={i} className={cn("flex flex-col p-4", i === 1 && "border-s border-bk-ink/10")}>
                <button
                  type="button"
                  onClick={() => step(i === 0 ? 0 : 1)}
                  aria-label={`${t2String("next", locale)}: ${c.name}`}
                  disabled={contenders.length < 3}
                  className="group relative block aspect-square w-full rounded-[20px] disabled:cursor-default lg:aspect-[4/3]"
                >
                  <span key={c.id} className="absolute inset-0 overflow-hidden rounded-[20px] motion-safe:animate-[volt-in_.45s_cubic-bezier(.2,.8,.2,1)_both]">
                    <Pic src={c.image} alt={c.name} sizes="(max-width:1024px) 45vw, 28vw" className="p-2" />
                  </span>
                  {contenders.length > 2 && (
                    <span className="absolute bottom-0 end-0 grid h-11 w-11 place-items-center rounded-full bg-bk-ink text-bk-surface transition-transform duration-300 group-hover:rotate-180 motion-reduce:transition-none">
                      <T2Icon name="swap" className="h-[18px] w-[18px]" />
                    </span>
                  )}
                </button>
                <StoreLink href={c.href} className="mt-3 flex min-h-11 flex-1 flex-col justify-between gap-1">
                  <span className="line-clamp-2 font-bk-body text-[14px] font-medium leading-[1.5] lg:text-base">{c.name}</span>
                  <span className="font-bk-display text-[22px] font-bold leading-tight tabular-nums lg:text-[32px]">
                    <bdi>{c.amount}</bdi> <span className="font-bk-body text-[11px] font-medium text-bk-ink-soft">{c.currency}</span>
                  </span>
                </StoreLink>
              </div>
            ))}
          </div>
          <dl aria-live="polite">
            {rows.map((r) => {
              const [a, b] = r.cells;
              const bars = barWidths(a, b);
              return (
                <div key={r.key} className="grid grid-cols-2 border-t border-bk-ink/10">
                  <dt className="col-span-2 px-4 pt-2.5 font-bk-body text-[12px] text-bk-ink-soft">{r.label}</dt>
                  {[a, b].map((s, i) => (
                    <dd key={i} className={cn("px-4 pb-3 font-bk-display text-[16px] font-bold leading-[1.5] lg:text-[20px]", i === 1 && "border-s border-bk-ink/10", !s && "opacity-30")}>
                      <bdi>{s?.value ?? "–"}</bdi>
                      {bars && (
                        <span aria-hidden="true" className="mt-1.5 block h-2 overflow-hidden rounded-full bg-bk-ink/10 lg:h-2.5">
                          <span className={cn("block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none", bars[i] === 100 ? "bg-bk-primary text-bk-on-primary" : "bg-bk-ink")} style={{ width: `${bars[i]}%` }} />
                        </span>
                      )}
                    </dd>
                  ))}
                </div>
              );
            })}
          </dl>
        </div>
      </div>
    </section>
  );
}
