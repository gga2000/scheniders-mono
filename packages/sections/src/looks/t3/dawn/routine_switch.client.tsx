"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPieces, formatPrice } from "../../../helpers/format";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, PHOTO_EDGE, ScenePhoto, say, type SlimProduct } from "../shared";
import { useAddProducts } from "../use-add";

export interface Routine {
  image: string;
  imageWide: string;
  heading: string;
  sub: string;
  steps: (SlimProduct & { step: string })[];
  /** The steps really follow each other; if not, they are just products. */
  ordered: boolean;
}

/** On the store's root while the evening shows; the look's skin reads it. */
export const DUSK_ATTR = "data-dawn-dusk";

const CREAM = "#fdf0e6";
const COCOA = "#2b1a14";
const NIGHT = "#171a45";

const CSS = `
.dawn-photo{transition:opacity 1100ms cubic-bezier(.4,0,.3,1)}
.dawn-word{transition:opacity 500ms ease,translate 700ms cubic-bezier(.2,.7,.2,1)}
.dawn-knob{transition:left 480ms cubic-bezier(.5,.05,.2,1),background-color 480ms ease}
.dawn-key,.dawn-pill{transition:color 300ms ease,background-color 480ms ease}
@media (prefers-reduced-motion:reduce){.dawn-photo,.dawn-word,.dawn-knob,.dawn-key,.dawn-pill{transition:none}}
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
  const quick = now.steps.filter((s) => s.quick);
  const total = quick.reduce((sum, s) => sum + s.price, 0);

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
      {/* One place photographed twice, by day and by night. */}
      <div className="relative h-[min(100svh,54rem)] min-h-[39rem] overflow-hidden lg:h-[min(100svh,58rem)]">
        {[morning, evening].map((r, i) => (
          <div key={i} aria-hidden="true" className="dawn-photo absolute inset-0" style={{ opacity: i === 0 || dusk ? 1 : 0 }}>
            <ScenePhoto src={r.image} wide={r.imageWide} priority={i === 0} className="object-[72%_100%] lg:object-[0%_85%]" />
          </div>
        ))}
        <div className={cn("relative mx-auto flex h-full max-w-[86rem] flex-col items-end px-6 pt-28 lg:justify-center lg:px-14 lg:pt-0", rtl ? "text-right" : "text-left")}>
          <div className="w-full lg:w-[46%]">
            <div className="grid">
              {[morning, evening].map((r, i) => {
                const on = dusk === (i === 1);
                const Tag = i === 0 ? "h1" : "p";
                return (
                  <div
                    key={i}
                    aria-hidden={!on}
                    className="dawn-word col-start-1 row-start-1"
                    style={{ color: i === 1 ? CREAM : COCOA, opacity: on ? 1 : 0, translate: on ? "0 0" : i === 1 ? "0 -16px" : "0 16px" }}
                  >
                    <Tag className="font-bk-display text-[2.85rem] font-semibold leading-[1.22] tracking-[-0.01em] text-balance lg:text-[5rem] lg:leading-[1.15]">{r.heading}</Tag>
                    {r.sub && <p className="mt-2 text-pretty text-base leading-relaxed lg:mt-4 lg:text-xl">{r.sub}</p>}
                  </div>
                );
              })}
            </div>
            <div
              role="group"
              aria-label={say(locale, "وقت الروتين", "Time of the routine")}
              className={cn("dawn-pill relative mt-6 grid w-[15.5rem] grid-cols-2 rounded-full p-1 lg:mt-9 lg:w-72", rtl && "ml-auto")}
              style={{ backgroundColor: dusk ? "rgb(253 240 230 / .18)" : "rgb(255 255 255 / .55)" }}
            >
              <span
                aria-hidden="true"
                className="dawn-knob absolute inset-y-1 w-[calc(50%-0.25rem)] rounded-full"
                style={{ left: dusk === rtl ? "0.25rem" : "50%", backgroundColor: dusk ? CREAM : COCOA }}
              />
              {(rtl ? [true, false] : [false, true]).map((isDusk) => {
                const on = dusk === isDusk;
                return (
                  <button
                    key={String(isDusk)}
                    type="button"
                    onClick={() => pick(isDusk)}
                    aria-pressed={on}
                    className={cn("dawn-key relative flex h-11 items-center justify-center gap-2 rounded-full text-[0.95rem] font-semibold lg:h-12", rtl && "flex-row-reverse")}
                    style={{ color: on ? (dusk ? NIGHT : CREAM) : dusk ? CREAM : COCOA }}
                  >
                    {isDusk ? <MoonMark /> : <SunMark />}
                    {isDusk ? say(locale, "المسا", "Evening") : say(locale, "الصبح", "Morning")}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {now.steps.length > 0 && (
        <div className="mx-auto max-w-[80rem] pb-12 pt-10 lg:px-8 lg:pb-24 lg:pt-20">
          <h2 className={cn("mb-5 px-5 font-bk-display text-2xl font-semibold lg:mb-8 lg:px-0 lg:text-4xl", rtl ? "text-right" : "text-left")}>
            {!now.ordered ? say(locale, "ابدي من هنا", "Start here") : dusk ? say(locale, "خطوات المسا بالترتيب", "Your evening, step by step") : say(locale, "خطوات الصبح بالترتيب", "Your morning, step by step")}
          </h2>
          <ol
            key={dusk ? "e" : "m"}
            className={cn(
              "hide-scrollbar flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 lg:grid lg:grid-cols-4 lg:gap-6 lg:overflow-visible lg:px-0",
              rtl && "[direction:rtl]",
            )}
          >
            {now.steps.map((s, i) => (
              <li key={s.id} className="w-[43vw] max-w-[15rem] shrink-0 snap-start lg:w-auto lg:max-w-none">
                <StoreLink href={s.href} className={cn("group block", PRESSABLE)}>
                  <span className={cn("relative block aspect-[5/6] overflow-hidden rounded-2xl bg-bk-surface-alt", PHOTO_EDGE)}>
                    {s.image && <FillPhoto src={s.image} alt={s.name} sizes="(min-width:1024px) 300px, 43vw" className="transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none" />}
                  </span>
                  <span className={cn("mt-3 block", rtl ? "text-right" : "text-left")}>
                    {now.ordered && (
                      <span className="flex items-baseline gap-1.5 text-sm text-bk-ink-soft">
                        <span className="tabular-nums">{i + 1}</span>
                        {s.step}
                      </span>
                    )}
                    <span className="mt-0.5 block font-medium leading-snug">{s.name}</span>
                  </span>
                  <LookPrice product={{ price: s.price, compare_at_price: s.compare }} locale={locale} className="mt-1 text-[0.95rem]" />
                </StoreLink>
              </li>
            ))}
          </ol>
          {now.ordered && quick.length >= 2 && (
            <div className="mt-7 px-5 lg:mt-10 lg:flex lg:justify-center lg:px-0">
              <button
                type="button"
                onClick={() => {
                  addAll(quick);
                  setAdded(true);
                }}
                className={cn(
                  "flex min-h-14 w-full items-center justify-between gap-6 rounded-full bg-bk-primary px-7 text-base font-semibold text-bk-on-primary lg:w-auto lg:min-w-[26rem]",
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
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
    </svg>
  );
}

function MoonMark() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4 8.2 8.2 0 1 0 20 14.2Z" />
    </svg>
  );
}
