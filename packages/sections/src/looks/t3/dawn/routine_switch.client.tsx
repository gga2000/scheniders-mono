"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPieces, formatPrice } from "../../../helpers/format";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, type SlimProduct } from "../shared";
import { useAddProducts } from "../use-add";

export interface Routine {
  image: string;
  heading: string;
  sub: string;
  steps: (SlimProduct & { step: string })[];
}

/** On the store's root while the evening shows; the look's skin reads it. */
export const DUSK_ATTR = "data-dawn-dusk";

const CSS = `
.dawn-sky{--t:900ms}
.dawn-wheel{transition:rotate var(--t) cubic-bezier(.6,.05,.2,1)}
.dawn-photo{transition:opacity var(--t) ease}
.dawn-word{transition:opacity 420ms ease,translate 620ms cubic-bezier(.2,.7,.2,1),filter 420ms ease}
.dawn-knob{transition:left 520ms cubic-bezier(.5,.05,.2,1),background-color 520ms ease}
@media (prefers-reduced-motion:reduce){.dawn-wheel,.dawn-photo,.dawn-word,.dawn-knob{transition:none}}
`;

export function RoutineSwitchClient({
  morning,
  evening,
  tintPage,
  locale,
}: {
  morning: Routine;
  evening: Routine;
  tintPage: boolean;
  locale: LocaleCode;
}) {
  const [dusk, setDusk] = useState(false);
  const [added, setAdded] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const addAll = useAddProducts();
  const rtl = readsRtl(locale);
  const now = dusk ? evening : morning;
  const total = now.steps.filter((s) => s.quick).reduce((sum, s) => sum + s.price, 0);
  const quick = now.steps.filter((s) => s.quick);

  // The time of day belongs to the whole page while this section is on it.
  useEffect(() => {
    if (!tintPage) return;
    const root = rootRef.current?.closest("[data-store-root]");
    root?.toggleAttribute(DUSK_ATTR, dusk);
    return () => root?.removeAttribute(DUSK_ATTR);
  }, [dusk, tintPage]);

  const pick = (toDusk: boolean) => {
    setDusk(toDusk);
    setAdded(false);
  };

  return (
    <section ref={rootRef} data-routine={dusk ? "evening" : "morning"} className="bg-bk-surface text-bk-ink">
      <style href="bk-routine-switch" precedence="bk-sections">{CSS}</style>
      <div className="dawn-sky relative h-[min(92svh,54rem)] min-h-[36rem] overflow-hidden bg-bk-secondary lg:h-[min(94svh,60rem)]">
        {[morning, evening].map((r, i) => {
          const on = dusk === (i === 1);
          return (
            <div key={i} className="dawn-photo absolute inset-0" style={{ opacity: on ? 1 : 0 }}>
              {/* A wide screen keeps the tall photo whole on one side and
                  carries its own colours out to the edges. */}
              <FillPhoto src={r.image} sizes="(min-width:1024px) 20vw, 100vw" priority={i === 0} className="object-[50%_100%] lg:scale-125 lg:object-top lg:blur-3xl" />
              <div className={cn("absolute inset-y-0 hidden aspect-[4/5] lg:block", rtl ? "left-[4%]" : "right-[4%]", "[mask-image:linear-gradient(to_right,transparent,#000_22%,#000_78%,transparent)]")}>
                <FillPhoto src={r.image} sizes="(min-width:1024px) 60vw, 1px" className="object-bottom" />
              </div>
            </div>
          );
        })}
        {/* The sun and the moon sit at the two ends of one wheel. */}
        <div
          aria-hidden="true"
          className={cn("dawn-wheel absolute left-1/2 top-[74%] h-0 w-0", rtl ? "lg:left-[52%]" : "lg:left-[48%]")}
          style={{ rotate: dusk ? "180deg" : "0deg" }}
        >
          <span
            className="absolute -left-14 -top-[21.5rem] h-28 w-28 rounded-full lg:-top-[36rem] lg:h-40 lg:w-40"
            style={{
              background: "radial-gradient(circle, #fff6e6 0 34%, rgb(255 214 170 / .55) 52%, transparent 72%)",
              translate: rtl ? "-7.5rem 0" : "7.5rem 0",
            }}
          />
          <span
            className="absolute -left-8 top-[16rem] h-16 w-16 rounded-full lg:top-[31rem] lg:h-24 lg:w-24"
            style={{ boxShadow: "inset 14px -8px 0 0 #f7e7da", rotate: "180deg", translate: rtl ? "7rem 0" : "-7rem 0" }}
          />
        </div>

        <div className="absolute inset-x-0 top-[15%] mx-auto max-w-6xl px-6 text-center lg:top-[34%] lg:px-8">
          <div className={cn("relative mx-auto grid max-w-3xl lg:mx-0 lg:w-1/2", rtl ? "lg:ml-auto lg:text-right" : "lg:text-left")}>
            {[morning, evening].map((r, i) => {
              const on = dusk === (i === 1);
              const Tag = i === 0 ? "h1" : "p";
              return (
                <div
                  key={i}
                  aria-hidden={!on}
                  className="dawn-word col-start-1 row-start-1"
                  style={{
                    color: i === 1 ? "#fbeadf" : "#3a1838",
                    opacity: on ? 1 : 0,
                    translate: on ? "0 0" : i === 1 ? "0 -28px" : "0 28px",
                    filter: on ? "none" : "blur(6px)",
                  }}
                >
                  <Tag className="font-bk-display text-[clamp(3.4rem,17vw,8rem)] font-medium leading-[1.08] text-balance">{r.heading}</Tag>
                  {r.sub && <p className="mx-auto mt-2 max-w-xs text-pretty lg:mx-0 lg:inline-block text-[0.95rem] leading-relaxed opacity-85 lg:max-w-md lg:text-lg">{r.sub}</p>}
                </div>
              );
            })}
          </div>
        </div>

        <div className={cn("absolute inset-x-0 bottom-6 mx-auto flex max-w-6xl justify-center px-6 lg:bottom-[22%] lg:px-8", rtl ? "lg:justify-end" : "lg:justify-start")}>
          <div
            role="group"
            aria-label={say(locale, "وقت الروتين", "Time of the routine")}
            className="relative grid w-full max-w-[19rem] grid-cols-2 rounded-full p-1.5 backdrop-blur-md"
            style={{ backgroundColor: dusk ? "rgb(251 234 223 / .16)" : "rgb(255 255 255 / .42)" }}
          >
            <span
              aria-hidden="true"
              className="dawn-knob absolute inset-y-1.5 w-[calc(50%-0.375rem)] rounded-full"
              style={{
                left: dusk === rtl ? "0.375rem" : "50%",
                backgroundColor: dusk ? "#fbeadf" : "#3a1838",
              }}
            />
            {(rtl ? [true, false] : [false, true]).map((isDusk) => {
              const on = dusk === isDusk;
              return (
                <button
                  key={String(isDusk)}
                  type="button"
                  onClick={() => pick(isDusk)}
                  aria-pressed={on}
                  className={cn("relative flex h-12 items-center justify-center gap-2 rounded-full text-base font-semibold", rtl && "flex-row-reverse")}
                  style={{ color: on ? (dusk ? "#3a1838" : "#fbeadf") : dusk ? "#fbeadf" : "#3a1838" }}
                >
                  {isDusk ? <MoonMark /> : <SunMark />}
                  {isDusk ? say(locale, "المسا", "Evening") : say(locale, "الصبح", "Morning")}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {now.steps.length > 0 && (
        <div className="mx-auto max-w-6xl py-9 lg:py-14">
          <ol
            key={dusk ? "e" : "m"}
            className={cn(
              "hide-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible lg:px-8",
              rtl && "[direction:rtl]",
            )}
          >
            {now.steps.map((s, i) => (
              <li key={s.id} className="relative w-[62vw] max-w-[17rem] shrink-0 snap-center lg:w-auto lg:max-w-none">
                <StoreLink href={s.href} className={cn("group block", PRESSABLE)}>
                  <span className="relative block aspect-[4/5] overflow-hidden rounded-bk-card bg-bk-surface-alt">
                    {s.image && <FillPhoto src={s.image} alt={s.name} sizes="(min-width:1024px) 270px, 62vw" className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />}
                    <span
                      aria-hidden="true"
                      className="absolute right-4 top-2 font-bk-display text-[4.5rem] font-medium leading-none tabular-nums text-[#3a1838]"
                      style={rtl ? undefined : { right: "auto", left: "1rem" }}
                    >
                      {i + 1}
                    </span>
                  </span>
                  <span className={cn("mt-3 block", rtl ? "text-right" : "text-left")}>
                    {s.step && <span className="block text-sm text-bk-ink-soft">{s.step}</span>}
                    <span className="block text-lg font-medium leading-snug">{s.name}</span>
                  </span>
                  <LookPrice product={{ price: s.price, compare_at_price: s.compare }} locale={locale} className="mt-1 text-base font-semibold" />
                </StoreLink>
              </li>
            ))}
          </ol>
          {quick.length >= 2 && (
            <div className="mt-7 px-5 lg:flex lg:justify-center lg:px-8">
              <button
                type="button"
                onClick={() => {
                  addAll(quick);
                  setAdded(true);
                }}
                className={cn(
                  "flex min-h-14 w-full items-center justify-between gap-6 rounded-full bg-bk-primary px-6 text-base font-semibold text-bk-on-primary lg:w-auto lg:min-w-[26rem]",
                  rtl && "flex-row-reverse",
                  PRESSABLE,
                )}
              >
                <span aria-live="polite">
                  {added
                    ? say(locale, "صارت كلها بالسلة", "All in your cart")
                    : say(locale, `ضيفيهن كلهن (${formatPieces(quick.length, locale)})`, `Add all ${quick.length}`)}
                </span>
                <bdi className="whitespace-nowrap tabular-nums">{formatPrice(total, locale)}</bdi>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function SunMark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
    </svg>
  );
}

function MoonMark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4 8.2 8.2 0 1 0 20 14.2Z" />
    </svg>
  );
}
