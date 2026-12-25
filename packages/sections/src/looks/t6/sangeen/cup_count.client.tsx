"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, say } from "../../t3/shared";
import { strengthAt, useTea, type Strength } from "./strength";

/** The glasses stand 3, 2 and 3 on the table: centres in per cent of the
 *  tray, first one at the reading side. */
const SPOTS: [x: number, y: number][] = [
  [83.4, 17], [50, 17], [16.6, 17],
  [66.7, 50], [33.3, 50],
  [83.4, 83], [50, 83], [16.6, 83],
];

/** How dark the same tea is in the glass. */
const DEPTH: Record<Strength, number> = { light: 0.5, medium: 0.82, strong: 1 };

// The table keeps the orange the glasses were photographed on.
const CSS = `
.cups{background:#ee6a10;color:#260a02}
.cups-tea{transition:opacity 520ms ease,clip-path 760ms cubic-bezier(.3,.6,.2,1)}
.cups-glass{transition:scale 260ms cubic-bezier(.2,.7,.2,1)}
.cups-glass:active{scale:.95}
@media (prefers-reduced-motion:reduce){.cups-tea,.cups-glass{transition:none}}
`;

const round = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 2) / 2);

export function CupCountClient({
  heading,
  body,
  grams,
  waterMl,
  minutes,
  button,
  locale,
}: {
  heading: string;
  body: string;
  grams: Record<Strength, number>;
  waterMl: number;
  minutes: number;
  button: { label: string; href: string } | null;
  locale: LocaleCode;
}) {
  const [count, setCount] = useState(3);
  const [from, setFrom] = useState(0);
  const strength = useTea((s) => strengthAt(s.value));
  const rtl = readsRtl(locale);
  const water = count * waterMl;
  const facts: [amount: string, unit: string][] = [
    [String(round(count * grams[strength])), say(locale, "غم چاي", "g tea")],
    water >= 1000 ? [String(Math.round(water / 100) / 10), say(locale, "لتر ماي", "l water")] : [String(water), say(locale, "مل ماي", "ml water")],
    [String(minutes), say(locale, "دقايق تخدير", "min brewing")],
  ];

  return (
    <section data-cups={count} className="cups overflow-hidden">
      <style href="bk-cup-count" precedence="bk-sections">{CSS}</style>
      <div className={cn("mx-auto max-w-[84rem] px-5 pb-16 pt-14 lg:grid lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-16 lg:px-10 lg:py-28", rtl && "lg:[direction:rtl]")}>
        <div className={cn("[direction:ltr]", rtl ? "text-right" : "text-left")}>
          <h2 className="font-bk-display text-[3.1rem] font-black leading-[1.2] lg:text-8xl lg:leading-[1.2]">{heading}</h2>
          {body && <p className={cn("mt-1 max-w-md text-lg leading-relaxed lg:mt-4 lg:text-2xl lg:leading-relaxed", rtl && "ml-auto")}>{body}</p>}
        </div>
        <div className="[direction:ltr] lg:row-span-2">
          <div role="group" aria-label={heading} className="relative mx-auto mt-4 aspect-[1/.98] w-full max-w-[42rem] lg:mt-0">
            {SPOTS.map(([x, y], i) => {
              const n = i + 1;
              const full = n <= count;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={full}
                  aria-label={say(locale, `${n} استكان`, `${n} glasses`)}
                  onClick={() => {
                    setFrom(count);
                    setCount(n);
                  }}
                  className="cups-glass absolute aspect-square w-[42.5%] -translate-x-1/2 -translate-y-1/2 rounded-full [clip-path:circle(47%)]"
                  style={{ left: `${rtl ? x : 100 - x}%`, top: `${y}%` }}
                >
                  <FillPhoto src="/example-products/looks/t6_sangeen/cup-empty.webp" sizes="(min-width:1024px) 290px, 43vw" />
                  {/* The tea rises from the middle of the glass, one glass after the other. */}
                  <span
                    className="cups-tea absolute inset-0"
                    style={{
                      opacity: full ? DEPTH[strength] : 0,
                      clipPath: full ? "circle(52%)" : "circle(4%)",
                      transitionDelay: full ? `${Math.max(0, i - from) * 90}ms` : "0ms",
                    }}
                  >
                    <FillPhoto src="/example-products/looks/t6_sangeen/cup-full.webp" sizes="(min-width:1024px) 290px, 43vw" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className={cn("mt-6 [direction:ltr] lg:mt-0 lg:self-start", rtl ? "text-right" : "text-left")}>
          <dl aria-live="polite" className={cn("flex gap-7 lg:gap-12", rtl && "flex-row-reverse")}>
            {facts.map(([amount, unit]) => (
              <div key={unit} className="flex flex-col-reverse">
                <dt className="text-[0.95rem] font-semibold lg:text-xl">{unit}</dt>
                <dd className="font-bk-display text-[3.2rem] font-black leading-[1.1] tabular-nums lg:text-8xl lg:leading-[1.1]">{amount}</dd>
              </div>
            ))}
          </dl>
          {button && (
            <StoreLink href={button.href} className={cn("mt-7 inline-flex min-h-14 items-center rounded-full bg-[#fff0d9] px-8 text-lg font-bold text-[#2f0f05]", PRESSABLE)}>
              {button.label}
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}
