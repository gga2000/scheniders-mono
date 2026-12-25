"use client";

import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { emWidth } from "../../t3/mist/letters";
import { FillPhoto, ScenePhoto, say, type SlimProduct } from "../../t3/shared";
import { SlimCard } from "../slim-card";
import { TEA_PAGE } from "./skin";
import { strengthAt, useTea, type Strength } from "./strength";

export interface TeaLevel {
  strength: Strength;
  word: string;
  image: string;
  imageWide: string;
  /** Empty when its products were not found by strength. */
  heading: string;
  products: SlimProduct[];
}

/** Where each strength rests on the bar. */
const REST: Record<Strength, number> = { light: 0, medium: 50, strong: 100 };

const CSS = `${TEA_PAGE}
.tea-word{transition:opacity 420ms ease,translate 620ms cubic-bezier(.2,.75,.2,1),scale 620ms cubic-bezier(.2,.75,.2,1)}
.tea-knob{transition:scale 220ms cubic-bezier(.2,.7,.2,1)}
.tea-bar:active .tea-knob{scale:1.12}
.tea-shelf{animation:tea-in 620ms cubic-bezier(.2,.75,.2,1) both}
@keyframes tea-in{from{opacity:0;translate:0 14px}}
@media (prefers-reduced-motion:reduce){.tea-word,.tea-knob{transition:none}.tea-shelf{animation:none}}
`;

/** As big as the widest word allows, on a phone and on half a computer. */
function wordSize(levels: TeaLevel[]): CSSProperties {
  const widest = Math.max(...levels.map((l) => emWidth(l.word)), 1) * 1.05;
  return { "--word": `${Math.min(31, 85 / widest).toFixed(2)}vw`, "--word-wide": `min(${Math.min(16, 45 / widest).toFixed(2)}vw,${(41 / widest).toFixed(2)}rem)` } as CSSProperties;
}

const quiet = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;

/** Slide the tea to a value, easing out; returns the way to stop it. */
function pourTo(to: number, ms: number, done?: () => void): () => void {
  const from = useTea.getState().value;
  if (quiet() || from === to) {
    useTea.setState({ value: to });
    done?.();
    return () => undefined;
  }
  const start = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const t = Math.min(1, (now - start) / ms);
    useTea.setState({ value: from + (to - from) * (1 - (1 - t) ** 3) });
    if (t < 1) frame = requestAnimationFrame(step);
    else done?.();
  });
  return () => cancelAnimationFrame(frame);
}

export function TeaStrengthClient({
  heading,
  levels,
  tintPage,
  locale,
}: {
  heading: string;
  levels: TeaLevel[];
  tintPage: boolean;
  locale: LocaleCode;
}) {
  const now = useTea((s) => strengthAt(s.value));
  const rtl = readsRtl(locale);
  const shelf = levels.find((l) => l.strength === now) ?? levels[0];
  if (!shelf) return null;
  return (
    // `data-tea` dresses the whole page (./skin); the words on the photo
    // follow it with or without that.
    <section data-tea={tintPage ? now : undefined} data-tea-photo={now} className="bg-bk-surface text-bk-ink">
      <style href="bk-tea-strength" precedence="bk-sections">{CSS}</style>
      <div className="relative h-[min(calc(100svh-2.25rem),54rem)] min-h-[30rem] overflow-hidden text-[var(--tea-on-photo)] lg:h-[min(100svh,58rem)] lg:min-h-[33rem]">
        <TeaPhotos levels={levels} />
        <div className={cn("relative mx-auto flex h-full max-w-[90rem] flex-col items-end px-6 pb-[min(1.75rem,4svh)] pt-[min(6rem,15svh)] lg:px-16 lg:pb-[min(3.5rem,7svh)] lg:pt-[min(8rem,18svh)]", rtl ? "text-right" : "text-left")}>
          <div className="w-full lg:my-auto lg:w-1/2">
            <h1 className="text-xl font-semibold lg:text-3xl">{heading}</h1>
            <div
              aria-hidden="true"
              className={cn("grid grid-cols-[minmax(0,1fr)] font-bk-display text-[length:min(var(--word),17svh,9rem)] font-black leading-[1.32] lg:text-[length:min(var(--word-wide),30svh)]", rtl ? "justify-items-end" : "justify-items-start")}
              style={wordSize(levels)}
            >
              {levels.map((l) => (
                <span
                  key={l.strength}
                  className="tea-word col-start-1 row-start-1 whitespace-nowrap"
                  style={{ opacity: l.strength === now ? 1 : 0, translate: l.strength === now ? "0 0" : "0 1.5rem", scale: l.strength === now ? "1" : ".94", transformOrigin: rtl ? "100% 60%" : "0 60%" }}
                >
                  {l.word}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-auto w-full lg:mt-0 lg:w-1/2">
            <TeaBar levels={levels} now={now} label={heading} locale={locale} />
          </div>
        </div>
      </div>

      {shelf.products.length > 0 && (
        <div key={now} className={cn("tea-shelf mx-auto max-w-[90rem] pb-14 pt-8 lg:flex lg:items-center lg:gap-12 lg:px-16 lg:pb-24 lg:pt-14", rtl && "lg:flex-row-reverse")}>
          <h2 className={cn("mb-5 px-5 font-bk-display text-[2.1rem] font-black leading-tight text-balance lg:mb-0 lg:w-[26%] lg:shrink-0 lg:px-0 lg:text-7xl lg:leading-[1.25]", rtl ? "text-right" : "text-left")}>
            {shelf.heading || say(locale, "ابدي من هنا", "Start here")}
          </h2>
          <ul className={cn("hide-scrollbar flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 lg:min-w-0 lg:flex-1 lg:gap-6 lg:px-0", rtl && "[direction:rtl]")}>
            {shelf.products.map((p) => (
              <li key={p.id} className="w-[62vw] max-w-[21rem] shrink-0 snap-start [direction:ltr]">
                <SlimCard p={p} locale={locale} sizes="(min-width:1024px) 336px, 62vw" photoClassName="aspect-[4/5] rounded-[1.75rem]" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** The same glass three times over: each stronger one lies on the last and
 *  shows as much as the bar has poured. */
function TeaPhotos({ levels }: { levels: TeaLevel[] }) {
  const value = useTea((s) => s.value);
  const shown = [1, value / 50, (value - 50) / 50].map((o) => Math.min(1, Math.max(0, o)));
  return levels.map((l, i) => (
    <div key={l.strength} aria-hidden="true" className="absolute inset-0 [mask-image:linear-gradient(#000_80%,transparent_95%)]" style={{ opacity: shown[i], willChange: "opacity" }}>
      <ScenePhoto src={l.image} wide={l.imageWide} priority={i === 1} className="object-[34%_100%] max-lg:[@media(min-aspect-ratio:3/5)]:object-[34%_70%] lg:object-[0%_70%]" />
    </div>
  ));
}

/** The bar: a real glass of tea slides along it and darkens on the way. */
function TeaBar({ levels, now, label, locale }: { levels: TeaLevel[]; now: Strength; label: string; locale: LocaleCode }) {
  const value = useTea((s) => s.value);
  const rtl = readsRtl(locale);
  const stop = useRef<() => void>(() => undefined);
  const touched = useRef(false);
  const word = levels.find((l) => l.strength === now)?.word ?? "";

  // Once, soon after it is seen, the glass slides a little by itself: it can move.
  useEffect(() => {
    if (quiet()) return;
    const timer = setTimeout(() => {
      if (touched.current || useTea.getState().value !== 50) return;
      stop.current = pourTo(64, 700, () => {
        stop.current = pourTo(50, 900);
      });
    }, 1400);
    return () => {
      clearTimeout(timer);
      stop.current();
    };
  }, []);

  const pour = (to: Strength) => {
    touched.current = true;
    stop.current();
    stop.current = pourTo(REST[to], 520);
  };
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const half = box.height / 2;
    const at = Math.min(1, Math.max(0, (e.clientX - box.left - half) / Math.max(1, box.width - 2 * half)));
    useTea.setState({ value: (rtl ? 1 - at : at) * 100 });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const more = e.key === "ArrowUp" || e.key === (rtl ? "ArrowLeft" : "ArrowRight");
    const less = e.key === "ArrowDown" || e.key === (rtl ? "ArrowRight" : "ArrowLeft");
    if (!more && !less) return;
    e.preventDefault();
    const next = levels[levels.findIndex((l) => l.strength === now) + (more ? 1 : -1)];
    if (next) pour(next.strength);
  };

  const at = rtl ? 100 - value : value;
  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        aria-valuetext={word}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          touched.current = true;
          stop.current();
          e.currentTarget.setPointerCapture(e.pointerId);
          follow(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) follow(e);
        }}
        onPointerUp={() => pour(strengthAt(useTea.getState().value))}
        onPointerCancel={() => pour(strengthAt(useTea.getState().value))}
        className="tea-bar relative h-[var(--h)] cursor-grab touch-pan-y rounded-full ring-2 ring-inset ring-[#fff0d9]/60 [--h:3.75rem] active:cursor-grabbing lg:[--h:5.25rem]"
        // The bar is the tea itself, from honey to mahogany.
        style={{ background: `linear-gradient(to ${rtl ? "left" : "right"},#ffd487 6%,#f08a24 34%,#c43c06 58%,#3a0b02 94%)` }}
      >
        {/* The press goes to the bar, not to the glass: a mouse that takes hold
            of a photo drags the photo out of the page. */}
        <span
          aria-hidden="true"
          className="tea-knob pointer-events-none absolute top-1/2 aspect-square h-[158%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_6px_10px_rgb(40_10_0/.45)]"
          style={{ left: `calc(var(--h) / 2 + (100% - var(--h)) * ${at / 100})` }}
        >
          {/* Only the saucer: the paper it was shot on stays behind. */}
          <span className="absolute inset-0 [clip-path:circle(36.6%)]">
            <FillPhoto src="/example-products/looks/t6_sangeen/cup-empty.webp" sizes="160px" />
            <span className="absolute inset-0" style={{ opacity: 0.28 + (value / 100) * 0.72 }}>
              <FillPhoto src="/example-products/looks/t6_sangeen/cup-full.webp" sizes="160px" />
            </span>
          </span>
        </span>
      </div>
      {/* Here the photo has faded into the page: the page's ink, not the photo's. */}
      <div className={cn("mt-2 flex justify-between px-1 text-[0.95rem] text-bk-ink lg:text-lg", rtl && "flex-row-reverse")}>
        {levels.map((l) => (
          <button key={l.strength} type="button" onClick={() => pour(l.strength)} className={cn("min-h-11 px-3", l.strength === now ? "font-extrabold" : "font-medium")}>
            {l.word}
          </button>
        ))}
      </div>
    </div>
  );
}
