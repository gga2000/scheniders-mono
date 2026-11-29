"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "./types";
import { fitLayout, PERSON_CM, shownSize } from "./helpers/fit-scale";
import { isOptimizableImageHost } from "./helpers/image";
import { MaterialIcon } from "./helpers/primitives";
import { showroomString } from "./helpers/showroom-strings";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";
import { useVariantStore } from "./helpers/variant-store";

/** The drawing's frame, px: height, floor band, room kept above for the button. */
const FRAME_HEIGHT = 340;
const FLOOR = 58;
const TOP_ROOM = 70;
const SIDE = 20;
const GAP = 26;

const cm = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export function FitPreviewClient({
  product,
  name,
  heading,
  locale,
}: {
  product: Product;
  name: string;
  heading: string;
  locale: LocaleCode;
}) {
  const picks = useVariantStore((s) => s.picks[product.id]);
  const preview = useVariantStore((s) => s.preview[product.id] ?? null);
  const [measure, setMeasure] = useState(false);
  const frame = useRef<HTMLDivElement | null>(null);
  // A phone's width until measured; the drawing then follows the frame.
  const [width, setWidth] = useState(342);
  useEffect(() => {
    const el = frame.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shown = shownSize(product, picks);
  const layout = fitLayout(shown?.size ?? null, { width: width - SIDE * 2, height: FRAME_HEIGHT - FLOOR - TOP_ROOM, gap: GAP });
  if (!shown || !layout) return null;
  const { size, label } = shown;
  const image = preview ?? product.image_url ?? null;
  const pieceLeft = SIDE + layout.personWidth + GAP;
  const on = measure;
  // The document is LTR in every locale: Arabic rows flip with a class,
  // and each label takes its own direction from its words.
  const rtl = readsRtl(locale);

  return (
    <section data-fit-preview className="px-4 py-bk-md">
      <div className={cn("mb-2 flex items-baseline justify-between gap-3 font-bk-body", rtl && "flex-row-reverse")}>
        {heading && <h2 className="font-bk-display text-lg font-semibold text-bk-ink">{heading}</h2>}
        <span className="text-xs font-medium text-bk-ink-soft">{showroomString("approx", locale)}</span>
      </div>
      <div
        ref={frame}
        data-fit-frame
        data-fit-on={on ? "true" : "false"}
        className="relative overflow-hidden rounded-[2rem] bg-bk-surface-alt"
        style={{ height: FRAME_HEIGHT }}
      >
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0"
          style={{ height: FLOOR + 14, background: "color-mix(in srgb, var(--bk-ink) 6%, var(--bk-surface-alt))" }}
        />
        {/* The person, 170 cm at the piece's scale. */}
        <span
          aria-hidden
          data-fit-person
          className="absolute block text-bk-ink/25"
          style={{ left: SIDE, bottom: FLOOR, width: layout.personWidth, height: layout.personHeight }}
        >
          <svg viewBox="0 0 54 216" className="block size-full fill-current" preserveAspectRatio="none">
            <circle cx="27" cy="16" r="14" />
            <path d="M10 50c0-9 7-15 17-15s17 6 17 15v62c0 4-2 6-5 6v90c0 4-3 6-6 6s-5-2-5-6v-84h-2v84c0 4-2 6-5 6s-6-2-6-6v-90c-3 0-5-2-5-6z" />
          </svg>
          <b className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap font-bk-body text-[11.5px] font-semibold text-bk-ink-soft [unicode-bidi:plaintext]">
            {showroomString("you", locale, { cm: PERSON_CM })}
          </b>
        </span>
        {/* The piece, its width and height to scale. */}
        <span
          data-fit-piece
          className="absolute block transition-[width,height] duration-700 motion-reduce:transition-none"
          style={{ left: pieceLeft, bottom: FLOOR, width: layout.pieceWidth, height: layout.pieceHeight }}
        >
          {image && (
            <Image
              src={image}
              alt={showroomString("piece_alt", locale, { name })}
              fill
              sizes="(max-width: 640px) 70vw, 420px"
              unoptimized={!isOptimizableImageHost(image)}
              className="object-contain object-bottom drop-shadow-[0_16px_10px_color-mix(in_srgb,var(--bk-ink)_20%,transparent)]"
            />
          )}
        </span>
        {/* Width line under the piece, height line beside it. */}
        <span
          aria-hidden
          className={cn(
            "absolute h-3 border-x-2 border-bk-primary transition-transform duration-700 motion-reduce:transition-none",
            on ? "scale-x-100" : "scale-x-0",
          )}
          style={{ left: pieceLeft, width: layout.pieceWidth, bottom: FLOOR - 24 }}
        >
          <span className="absolute inset-x-0 top-[5px] h-0.5 bg-bk-primary text-bk-on-primary" />
        </span>
        <span
          aria-hidden
          className={cn(
            "absolute w-3 origin-bottom border-y-2 border-bk-primary transition-transform duration-700 motion-reduce:transition-none",
            on ? "scale-y-100" : "scale-y-0",
          )}
          style={{ left: pieceLeft + layout.pieceWidth + 8, height: layout.pieceHeight, bottom: FLOOR }}
        >
          <span className="absolute inset-y-0 left-[5px] w-0.5 bg-bk-primary text-bk-on-primary" />
        </span>
        <span
          data-fit-width
          className={cn(
            "absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-bk-primary px-2.5 py-0.5 [unicode-bidi:plaintext] font-bk-body text-xs font-semibold text-bk-on-primary transition-opacity duration-500",
            on ? "opacity-100" : "opacity-0",
          )}
          style={{ left: pieceLeft + layout.pieceWidth / 2, bottom: 8 }}
        >
          {showroomString("width", locale, { cm: `${cm(size.width_cm)} ${locale === "en" ? "cm" : "سم"}` })}
        </span>
        {size.height_cm !== null && (
          <span
            data-fit-height
            className={cn(
              "absolute whitespace-nowrap rounded-full bg-bk-primary px-2.5 py-0.5 [unicode-bidi:plaintext] font-bk-body text-xs font-semibold text-bk-on-primary transition-opacity duration-500",
              on ? "opacity-100" : "opacity-0",
            )}
            style={{ right: 10, bottom: FLOOR + layout.pieceHeight + 10 }}
          >
            {showroomString("height", locale, { cm: `${cm(size.height_cm)} ${locale === "en" ? "cm" : "سم"}` })}
          </span>
        )}
        {size.depth_cm !== null && (
          <span
            data-fit-depth
            className={cn(
              "absolute top-[62px] whitespace-nowrap rounded-full bg-bk-surface px-2.5 py-0.5 [unicode-bidi:plaintext] font-bk-body text-xs font-semibold text-bk-ink transition-opacity duration-500",
              rtl ? "left-4" : "right-4",
              on ? "opacity-100" : "opacity-0",
            )}
          >
            {showroomString("depth", locale, { cm: `${cm(size.depth_cm)} ${locale === "en" ? "cm" : "سم"}` })}
          </span>
        )}
        <button
          type="button"
          aria-pressed={on}
          onClick={() => setMeasure((m) => !m)}
          className={cn(
            "absolute top-3.5 inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 font-bk-body text-[13px] font-semibold text-bk-ink shadow-bk-card backdrop-blur-xl",
            rtl ? "right-3.5 flex-row-reverse" : "left-3.5",
            PRESSABLE,
          )}
          style={{ backgroundColor: "color-mix(in srgb, var(--bk-surface) 78%, transparent)" }}
        >
          <MaterialIcon name="straighten" className="text-lg" />
          {showroomString(on ? "hide_sizes" : "show_sizes", locale)}
        </button>
      </div>
      {label && (
        <p data-fit-label className="mt-2 font-bk-body text-xs font-medium text-bk-ink-soft">
          {showroomString("drawn_size", locale, { label })}
        </p>
      )}
    </section>
  );
}
