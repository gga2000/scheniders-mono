"use client";

// Client half of `age_picker`: the slider, the growing cutout and the
// "all ages" reset. The schema and the registry entry live in
// `./age_picker.tsx`, so the definition stays server-safe.

import Image from "next/image";
import { useId } from "react";
import { ageWord, type LocaleCode } from "@scheniders/shared";
import { isOptimizableImageHost } from "./helpers/image";
import { useKidsAge, useKidsAgeHydrated } from "./helpers/kids-age-store";
import { kidsString } from "./helpers/kids-strings";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";

/** Where the thumb rests before an age is chosen. */
const RESTING_AGE = 3;

/** The cutout hops when the age moves; reduced motion skips it. */
const CSS = `
@keyframes bk-kids-hop{40%{translate:0 -14px}}
@media (prefers-reduced-motion:no-preference){
[data-kids-hop]{animation:bk-kids-hop .5s cubic-bezier(.34,1.56,.64,1)}
[data-kids-buddy]{transition:scale .5s cubic-bezier(.34,1.56,.64,1)}
}
`;

/** Five evenly spaced tick labels from 0 to the oldest age. */
export function ageTicks(maxAge: number): number[] {
  const out = new Set<number>();
  for (let i = 0; i <= 4; i++) out.add(Math.round((maxAge * i) / 4));
  return [...out];
}

/** «عمره 5 سنين», with the number kept left to right. */
function AgeLine({ age, locale }: { age: number; locale: LocaleCode }) {
  const word = ageWord(age, locale);
  const m = word.match(/^(\D*)(\d+)(.*)$/);
  if (!m) return <span>{kidsString("age_is", locale, { age: word })}</span>;
  const [, before, num, after] = m;
  const [lead, tail] = kidsString("age_is", locale, { age: "\u0000" }).split("\u0000");
  return (
    <span data-i18n-field>
      {lead}
      {before}
      <bdi dir="ltr" className="text-[38px] tabular-nums" style={{ color: "var(--bk-primary, #ff7a3d)" }}>
        {num}
      </bdi>
      {after}
      {tail}
    </span>
  );
}

export function AgePickerClient({
  heading,
  maxAge,
  mascot,
  locale,
}: {
  heading: string;
  maxAge: number;
  mascot: string | null;
  locale: LocaleCode;
}) {
  useKidsAgeHydrated();
  const age = useKidsAge((s) => s.age);
  const setAge = useKidsAge((s) => s.setAge);
  const rtl = readsRtl(locale);
  const headingId = useId();
  const shown = Math.min(maxAge, age ?? RESTING_AGE);
  const pct = (shown / maxAge) * 100;
  const scale = 0.62 + (shown / maxAge) * 0.5;
  const fillSide = rtl ? "right" : "left";

  return (
    <section data-age-picker id="age" aria-labelledby={headingId} className="mx-auto max-w-2xl px-[18px] pt-[34px] lg:max-w-3xl">
      <style href="bk-kids-age" precedence="bk-sections">
        {CSS}
      </style>
      <h2 id={headingId} className="font-bk-display text-[29px] font-extrabold leading-snug text-bk-ink">
        {heading}
      </h2>
      <div className="relative mt-3.5 overflow-hidden px-[18px] pb-5 pt-[18px]" style={{ backgroundColor: "var(--bk-accent, #fff0b8)", borderRadius: "var(--bk-radius-card, 36px)" }}>
        {mascot && (
          <div aria-hidden className="relative flex h-[150px] items-end justify-center">
            <i
              className="absolute bottom-1 left-1/2 h-3.5 w-[120px] -translate-x-1/2 rounded-[50%] transition-[scale] duration-500"
              style={{ backgroundColor: "rgb(35 32 31 / 0.1)", scale: `${scale} 1` }}
            />
            <Image
              key={age ?? "none"}
              data-kids-buddy
              data-kids-hop={age !== null ? "" : undefined}
              src={mascot}
              alt=""
              width={118}
              height={140}
              unoptimized={!isOptimizableImageHost(mascot)}
              className="relative z-[1] h-[140px] w-auto origin-bottom object-contain"
              style={{ scale: String(scale) }}
            />
          </div>
        )}
        <p aria-live="polite" className="mt-1.5 text-center font-bk-display text-[30px] font-extrabold leading-snug text-bk-ink">
          {age === null ? <span className="text-xl text-bk-ink-soft">{kidsString("pick_age", locale)}</span> : <AgeLine age={age} locale={locale} />}
        </p>
        <div className="relative mx-1 mt-3.5 h-11">
          <i aria-hidden className="absolute inset-x-0 top-[18px] h-2 rounded-full" style={{ backgroundColor: "rgb(35 32 31 / 0.12)" }} />
          <i
            aria-hidden
            className={cn("absolute top-[18px] h-2 rounded-full transition-[width] duration-200", age === null && "opacity-40")}
            style={{ [fillSide]: 0, width: `${pct}%`, backgroundColor: "var(--bk-primary, #ff7a3d)" }}
          />
          <i
            aria-hidden
            className={cn("pointer-events-none absolute top-1.5 size-8 rounded-full transition-[left,right] duration-200", age === null && "opacity-60")}
            style={{
              [fillSide]: `calc(${pct}% - 16px)`,
              backgroundColor: "var(--bk-surface, #fffbf5)",
              boxShadow: "0 4px 10px rgb(35 32 31 / 0.25), inset 0 0 0 6px var(--bk-primary, #ff7a3d)",
            }}
          />
          <input
            type="range"
            dir={rtl ? "rtl" : "ltr"}
            min={0}
            max={maxAge}
            step={1}
            value={shown}
            aria-label={kidsString("child_age", locale)}
            aria-valuetext={age === null ? kidsString("all_ages", locale) : ageWord(age, locale)}
            onChange={(e) => setAge(Number(e.target.value))}
            className="absolute inset-0 m-0 h-11 w-full cursor-pointer opacity-0"
          />
        </div>
        <div aria-hidden className={cn("mx-1.5 mt-0.5 flex justify-between font-bk-body text-xs font-semibold tabular-nums text-bk-ink-soft", rtl && "[direction:rtl]")}>
          {ageTicks(maxAge).map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        {age !== null && (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              data-kids-all-ages
              onClick={() => setAge(null)}
              className="h-9 rounded-full bg-bk-surface px-4 font-bk-body text-[13px] font-semibold text-bk-ink"
            >
              {kidsString("all_ages", locale)}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
