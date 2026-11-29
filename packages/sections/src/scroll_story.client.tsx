// =====================================================================
// Client half of `scroll_story` — the pinned stage and its scroll hook.
// The schema and registry entry live in `./scroll_story.tsx`; the step
// maths in `./scroll_story.steps.ts`.
//
// One markup serves both modes. Pinned: the section is N screens tall, the
// stage sticks, and every step is laid over the others with only the
// active one visible. Reduced motion (`motion-reduce:` for the shopper's
// setting, `[data-bk-motion=reduce]` for the brand kit's): the section is
// as tall as its content, the stage is static and every step shows, one
// under the other. The switch is CSS only, so there is no layout jump.
// =====================================================================

"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cn, resolveI18n, type LocaleCode } from "@scheniders/shared";
import { isOptimizableImageHost } from "./helpers/image";
import { readsRtl } from "./helpers/reading";
import type { ClientSectionContext } from "./_types";
import type { Props, StoryStep } from "./scroll_story";
import { MAX_STORY_STEPS, storyProgress, storyStep } from "./scroll_story.steps";

type Tint = NonNullable<StoryStep["tint"]>;

const TINT_BG: Record<Tint, string> = {
  surface: "var(--bk-surface, #ffffff)",
  surface_alt: "var(--bk-surface-alt, #f5f0e6)",
  accent: "var(--bk-accent, #ffec8f)",
  secondary: "var(--bk-secondary, #ddf0c9)",
  primary: "var(--bk-primary, #ffd83a)",
};

const TINT_INK: Record<Tint, string> = {
  surface: "var(--bk-ink, #17150f)",
  surface_alt: "var(--bk-ink, #17150f)",
  accent: "var(--bk-on-accent, var(--bk-ink, #17150f))",
  secondary: "var(--bk-on-secondary, var(--bk-ink, #17150f))",
  primary: "var(--bk-on-primary, var(--bk-ink, #17150f))",
};

/** A step with no tint alternates, so neighbours never share a colour. */
const DEFAULT_TINTS: Tint[] = ["secondary", "accent", "surface_alt", "primary"];

/** Literal per count so Tailwind sees every class it must generate. */
const PINNED_HEIGHT: Record<number, string> = {
  1: "h-svh",
  2: "h-[200svh]",
  3: "h-[300svh]",
  4: "h-[400svh]",
};

const STEP_OF: Record<LocaleCode, (n: number, total: number) => string> = {
  ar: (n, total) => `الخطوة ${n} من ${total}`,
  en: (n, total) => `Step ${n} of ${total}`,
  ku: (n, total) => `هەنگاوی ${n} لە ${total}`,
};

function tintOf(step: StoryStep, i: number): Tint {
  return step.tint ?? DEFAULT_TINTS[i % DEFAULT_TINTS.length];
}

export function ScrollStoryRender({ props, ctx }: { props: Props; ctx: ClientSectionContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  // Desktop columns: the words on the reading side, the picture beside them.
  const textCol = rtl ? "lg:col-start-2" : "lg:col-start-1";
  const photoCol = rtl ? "lg:col-start-1" : "lg:col-start-2";
  // A step needs words to be a step; a photo alone would be a gallery.
  const steps = props.steps
    .filter((s) => resolveI18n(s.title_i18n, locale).trim() !== "")
    .slice(0, MAX_STORY_STEPS);
  const count = steps.length;
  const ref = useRef<HTMLElement | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || count < 2) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      setActive(storyStep(storyProgress(box.top, box.height, window.innerHeight), count));
    };
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [count]);

  if (count === 0) return null;
  const eyebrow = resolveI18n(props.eyebrow_i18n, locale);
  const stepOf = STEP_OF[locale] ?? STEP_OF.ar;

  return (
    <section
      ref={ref}
      aria-label={eyebrow || undefined}
      className={cn(
        "relative",
        PINNED_HEIGHT[count],
        "motion-reduce:h-auto [[data-bk-motion=reduce]_&]:h-auto",
      )}
    >
      <div
        className={cn(
          "sticky top-0 h-svh overflow-hidden",
          "motion-reduce:static motion-reduce:h-auto motion-reduce:overflow-visible",
          "[[data-bk-motion=reduce]_&]:static [[data-bk-motion=reduce]_&]:h-auto [[data-bk-motion=reduce]_&]:overflow-visible",
        )}
      >
        <ol className="relative h-full motion-reduce:h-auto [[data-bk-motion=reduce]_&]:h-auto">
          {steps.map((step, i) => {
            const tint = tintOf(step, i);
            const on = i === active;
            const title = resolveI18n(step.title_i18n, locale);
            const body = resolveI18n(step.body_i18n, locale);
            const badgeLabel = resolveI18n(step.badge_label_i18n, locale);
            return (
              <li
                key={i}
                data-active={on}
                aria-current={on ? "step" : undefined}
                className={cn(
                  // pb-32 keeps the words above the product page's sticky order
                  // bar, which is phone-only.
                  "absolute inset-0 flex flex-col px-bk-lg pb-32 pt-24 lg:pb-24",
                  "transition-opacity duration-bk-reveal ease-out",
                  on ? "opacity-100" : "pointer-events-none opacity-0",
                  "motion-reduce:pointer-events-auto motion-reduce:static motion-reduce:min-h-[80svh] motion-reduce:opacity-100 motion-reduce:transition-none",
                  "[[data-bk-motion=reduce]_&]:pointer-events-auto [[data-bk-motion=reduce]_&]:static [[data-bk-motion=reduce]_&]:min-h-[80svh] [[data-bk-motion=reduce]_&]:opacity-100 [[data-bk-motion=reduce]_&]:transition-none",
                )}
                style={{ backgroundColor: TINT_BG[tint], color: TINT_INK[tint] }}
              >
                {/* One reading column on a phone. On a desktop the picture
                    sits beside the words, which take the reading side and
                    centre on the picture's height. */}
                <div
                  className={cn(
                    "mx-auto flex w-full max-w-xl flex-1 flex-col",
                    rtl && "items-end text-right",
                    "lg:grid lg:max-w-5xl lg:grid-cols-2 lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:items-start lg:gap-x-bk-xl",
                  )}
                >
                  {eyebrow && (
                    <p className={cn("font-bk-body text-xs font-bold bk-caps tracking-[0.18em] opacity-70 lg:row-start-2", textCol)}>
                      {eyebrow}
                    </p>
                  )}
                  <div
                    className={cn(
                      "relative mx-auto my-bk-md w-full max-w-sm flex-1",
                      "lg:row-span-5 lg:row-start-1 lg:my-0 lg:h-full lg:max-w-md",
                      photoCol,
                    )}
                  >
                    {step.image_url && (
                      <Image
                        src={step.image_url}
                        alt=""
                        fill
                        sizes="(max-width: 640px) 90vw, 448px"
                        unoptimized={!isOptimizableImageHost(step.image_url)}
                        className={cn(
                          "object-contain drop-shadow-[0_24px_24px_rgb(0_0_0_/_0.18)]",
                          "transition-transform duration-bk-reveal ease-out",
                          on ? "scale-100" : "scale-95",
                          "motion-reduce:scale-100 [[data-bk-motion=reduce]_&]:scale-100",
                        )}
                      />
                    )}
                    {step.badge_value && (
                      <span
                        // The document is LTR in every locale: the corner flips by class.
                        className={cn(
                          "absolute top-2 flex min-w-20 flex-col items-center rounded-bk-pill px-bk-sm py-bk-xs",
                          rtl ? "left-0" : "right-0",
                        )}
                        style={{
                          backgroundColor: "var(--bk-ink, #17150f)",
                          color: "var(--bk-surface, #ffffff)",
                        }}
                      >
                        <bdi className="font-bk-display text-2xl font-black tabular-nums leading-none">
                          {step.badge_value}
                        </bdi>
                        {badgeLabel && <span className="mt-0.5 font-bk-body text-[11px] font-bold">{badgeLabel}</span>}
                      </span>
                    )}
                  </div>
                  <h3
                    className={cn("font-bk-display text-3xl font-black leading-tight lg:row-start-3 lg:mt-bk-xs lg:text-5xl", textCol)}
                    style={{ fontFamily: "var(--bk-font-display, inherit)" }}
                  >
                    {title}
                  </h3>
                  {body && (
                    <p
                      className={cn(
                        "mt-bk-xs max-w-md font-bk-body text-base leading-relaxed opacity-80 lg:row-start-4 lg:mt-bk-sm lg:text-lg",
                        textCol,
                        rtl && "lg:justify-self-end",
                      )}
                    >
                      {body}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {count > 1 && (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 bottom-24 flex justify-center gap-1.5 motion-reduce:hidden [[data-bk-motion=reduce]_&]:hidden",
              // The first step is the first dot on the reading side.
              rtl && "flex-row-reverse",
            )}
          >
            {steps.map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-bk-base",
                  i === active ? "w-7" : "w-1.5 opacity-30",
                )}
                style={{ backgroundColor: "var(--bk-ink, #17150f)" }}
              />
            ))}
          </div>
        )}
        <p className="sr-only" aria-live="polite">
          {count > 1 ? stepOf(active + 1, count) : ""}
        </p>
      </div>
    </section>
  );
}
