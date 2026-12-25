"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { isOptimizableImageHost } from "./helpers/image";
import { cn } from "./helpers/utils";

export interface TimelineStep {
  title: string;
  body: string;
  /** Where the merchant's words for it are kept. None: the product's own making time. */
  field?: string;
}

/** The dark band: the Showroom's walnut, made from the ink so any kit can use it. */
const DARK_BAND = "color-mix(in srgb, var(--bk-ink) 88%, var(--bk-primary))";

export function OrderTimelineClient({
  tone,
  kicker,
  heading,
  lead,
  photos,
  steps,
  rtl,
}: {
  /** Arabic and Kurdish: the line and its dots sit on the right (the
   *  document is LTR in every locale, so sides are physical). */
  rtl: boolean;
  tone: "dark" | "light";
  kicker: string;
  heading: string;
  lead: string;
  photos: Array<{ image: string; caption: string }>;
  steps: TimelineStep[];
}) {
  const list = useRef<HTMLOListElement | null>(null);
  // The line fills once the steps come into view; drawn full without the observer.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setFilled(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setFilled(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const dark = tone === "dark";
  const intro = Boolean(kicker || heading || lead || photos.length > 0);
  return (
    <section data-order-timeline={tone} className={cn(dark ? "px-3 py-bk-lg md:px-4" : "px-4 py-bk-md")}>
      {/* The light block keeps to the product page's column; the band to the
          content box, its words on the reading side of the steps when wide. */}
      <div
        className={cn(
          "mx-auto",
          dark ? "max-w-6xl rounded-[2.4rem] px-5 pb-7 pt-8 md:px-12 md:py-12" : "max-w-xl",
          dark && intro && "md:grid md:grid-cols-2 md:items-center md:gap-x-12",
          rtl && "[direction:rtl]",
        )}
        style={dark ? { background: DARK_BAND, color: "var(--bk-surface)" } : undefined}
      >
        {intro && (
          <div>
            {kicker && (
              <p
                className="font-bk-body text-[12.5px] font-semibold"
                style={{ color: dark ? "color-mix(in srgb, var(--bk-primary) 45%, var(--bk-surface))" : "var(--bk-primary)" }}
              >
                {kicker}
              </p>
            )}
            {heading && (
              <h2 className={cn("font-bk-display font-semibold leading-[1.4]", dark ? "text-[29px] md:text-[34px]" : "text-lg text-bk-ink")}>{heading}</h2>
            )}
            {lead && (
              <p className="mt-1.5 font-bk-body text-[14.5px] leading-[1.9]" style={{ color: dark ? "color-mix(in srgb, var(--bk-surface) 78%, transparent)" : "var(--bk-ink-soft)" }}>
                {lead}
              </p>
            )}
            {photos.length > 0 && (
              <div className={cn("mt-4 grid gap-2.5", photos.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
                {photos.map((p, i) => (
                  <figure key={i} className="relative m-0 aspect-square overflow-hidden rounded-[1.4rem]">
                    <Image src={p.image} alt={p.caption} fill sizes="(max-width: 640px) 50vw, 320px" unoptimized={!isOptimizableImageHost(p.image)} className="object-cover" />
                    {p.caption && (
                      <figcaption
                        className={cn("absolute bottom-2 rounded-full", rtl ? "right-2" : "left-2", "px-3 py-1 font-bk-body text-xs font-semibold text-bk-ink backdrop-blur-xl")}
                        style={{ backgroundColor: "color-mix(in srgb, var(--bk-surface) 78%, transparent)" }}
                      >
                        {p.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            )}
          </div>
        )}
        <ol
          ref={list}
          data-timeline-steps
          data-filled={filled ? "true" : "false"}
          className={cn("relative grid gap-[18px]", rtl ? "pr-[34px]" : "pl-[34px]", intro && "mt-5", dark && intro && "md:mt-0")}
        >
          <span
            aria-hidden
            className={cn("absolute top-2 bottom-2 w-0.5", rtl ? "right-[10px]" : "left-[10px]")}
            style={{ background: dark ? "color-mix(in srgb, var(--bk-surface) 18%, transparent)" : "var(--bk-divider, color-mix(in srgb, var(--bk-ink) 12%, transparent))" }}
          />
          <span
            aria-hidden
            className={cn("absolute top-2 w-0.5 origin-top bg-bk-primary text-bk-on-primary transition-transform duration-[2200ms] ease-out motion-reduce:transition-none", rtl ? "right-[10px]" : "left-[10px]")}
            style={{ height: "calc(100% - 16px)", transform: filled ? "scaleY(1)" : "scaleY(0)" }}
          />
          {steps.map((s, i) => (
            <li key={i} className="relative list-none font-bk-body text-sm leading-[1.7]" style={{ color: dark ? "color-mix(in srgb, var(--bk-surface) 78%, transparent)" : "var(--bk-ink-soft)" }}>
              <span
                aria-hidden
                className={cn("absolute top-[5px] z-[1] size-3.5 rounded-full", rtl ? "-right-[30px]" : "-left-[30px]")}
                style={{ background: dark ? DARK_BAND : "var(--bk-surface)", boxShadow: "inset 0 0 0 2px var(--bk-primary)" }}
              />
              <b data-i18n-field={s.field ? `${s.field}.title_i18n` : ""} className={cn("block text-[15.5px] font-semibold", dark ? "" : "text-bk-ink")} style={dark ? { color: "var(--bk-surface)" } : undefined}>
                {s.title}
              </b>
              {/* A line of its own, like the title: inline, the step would find no words to read its side from (globals.css). */}
              <span data-i18n-field={s.field ? `${s.field}.body_i18n` : ""} className="block">{s.body}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
