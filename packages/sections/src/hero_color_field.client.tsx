"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { beautyString } from "./helpers/beauty-strings";
import { isOptimizableImageHost } from "./helpers/image";
import { MaterialIcon } from "./helpers/primitives";
import { readsRtl } from "./helpers/reading";
import { StoreLink } from "./helpers/store-context";
import { cn, PRESSABLE } from "./helpers/utils";

export interface ColorSlide {
  id: string;
  href: string;
  name: string;
  word: string;
  line: string;
  price: string;
  image: string;
  tint: string;
}

// The bob is slow and small; it runs only when the shopper allows motion,
// and the store's own "reduce motion" switch stops it too (globals.css).
const CSS = `
@keyframes bk-cf-bob {
  0%, 100% { transform: translateY(0) rotate(-2deg); }
  50% { transform: translateY(-10px) rotate(1deg); }
}
@media (prefers-reduced-motion: no-preference) {
  .bk-cf-bob { animation: bk-cf-bob calc(var(--bk-duration-reveal, 600ms) * 8) ease-in-out infinite; }
}
`;

export function HeroColorFieldClient({
  slides,
  cta,
  locale,
}: {
  slides: ColorSlide[];
  cta: string;
  locale: LocaleCode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  // The document is LTR in every locale: the track takes a right-to-left
  // direction of its own in Arabic, and the arrow points the reading way.
  const rtl = readsRtl(locale);

  // Which slide is on screen, from the scroll position (works the same
  // in RTL, where scrollLeft runs negative).
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => {
      const i = Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth));
      setActive(Math.min(slides.length - 1, Math.max(0, i)));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [slides.length]);

  const goTo = (i: number) => {
    const el = track.current;
    const slide = el?.children[i] as HTMLElement | undefined;
    slide?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
  };

  return (
    <section data-hero-color-field className="relative">
      <style href="bk-hero-color-field" precedence="bk-sections">
        {CSS}
      </style>
      {/* In Arabic the slides run from the right, so the next product comes
          in from the left; the name block and the arrow then sit by the
          track's own direction. */}
      <div
        ref={track}
        className={cn(
          "flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          rtl && "[direction:rtl]",
        )}
      >
        {slides.map((s, i) => (
          <article
            key={s.id}
            data-color-slide={s.id}
            aria-label={beautyString("slide", locale, { n: i + 1, total: slides.length })}
            // The top padding clears the dots, so the product never sits
            // under them.
            className="relative flex min-h-[34rem] w-full shrink-0 snap-start flex-col overflow-hidden px-bk-md pb-bk-lg pt-16"
            style={{ backgroundColor: s.tint, color: "var(--bk-ink, #2b1f23)" }}
          >
            {/* The faded word: decoration, so it is hidden from readers. */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-16 select-none overflow-hidden whitespace-nowrap text-center font-bk-display text-[7.5rem] font-black leading-none opacity-[0.1]"
            >
              {s.word}
            </span>
            <div className="relative mx-auto flex h-72 w-full max-w-xs flex-1 items-center justify-center">
              <div className="bk-cf-bob relative h-full w-full">
                <Image
                  src={s.image}
                  alt={s.name}
                  fill
                  priority={i === 0}
                  sizes="(max-width: 640px) 80vw, 320px"
                  unoptimized={!isOptimizableImageHost(s.image)}
                  className="object-contain drop-shadow-[0_24px_28px_rgb(43_31_35_/_0.18)]"
                  style={{ borderRadius: "var(--bk-radius-card, 1.75rem)" }}
                />
              </div>
            </div>
            <div className="relative mx-auto mt-bk-md flex w-full max-w-3xl items-end justify-between gap-bk-sm">
              <div className={cn("min-w-0", rtl && "text-right")}>
                <h2 className="font-bk-display text-3xl font-black leading-tight text-balance">{s.name}</h2>
                {s.line && <p className="mt-1 font-bk-body text-sm leading-snug">{s.line}</p>}
                {s.price && (
                  <p className="mt-bk-xs font-bk-display text-xl font-black tabular-nums">
                    <bdi>{s.price}</bdi>
                  </p>
                )}
              </div>
              <StoreLink
                href={s.href}
                aria-label={`${cta}: ${s.name}`}
                className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-full", PRESSABLE)}
                style={{ backgroundColor: "var(--bk-ink, #2b1f23)", color: s.tint }}
              >
                <MaterialIcon name="arrow_forward" className={cn("text-2xl", rtl && "rotate-180")} />
              </StoreLink>
            </div>
          </article>
        ))}
      </div>
      {slides.length > 1 && (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 top-bk-sm flex justify-center gap-1.5",
            // The first dot is the first slide, on the reading side.
            rtl && "[direction:rtl]",
          )}
        >
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              data-color-dot={i}
              aria-label={beautyString("slide", locale, { n: i + 1, total: slides.length })}
              aria-current={i === active}
              onClick={() => goTo(i)}
              className="pointer-events-auto flex h-11 items-center px-0.5"
            >
              <span
                className="block h-1.5 rounded-full transition-[width] duration-bk-base motion-reduce:transition-none"
                style={{
                  width: i === active ? "1.5rem" : "0.375rem",
                  backgroundColor: "var(--bk-ink, #2b1f23)",
                  opacity: i === active ? 1 : 0.35,
                }}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
