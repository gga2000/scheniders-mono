"use client";

// =====================================================================
// fit_preview — the drawing ("will it fit?")
// =====================================================================
// The heading and the measurements button on one row, the frame with the
// person and the piece standing on the floor, and a caption under it.
// The person stands on the reading side (the right in Arabic), and every
// label is centred on what it names and kept inside the frame; the piece
// stands far enough from the person that no label touches another
// (helpers/fit-scale `placeFit`, from the labels' measured widths). The
// drawing appears once the frame and its labels are measured, so it is
// laid out once, where it stays. The frame reads as one picture to a
// screen reader: the piece, the person and every measurement.
// =====================================================================

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "./types";
import { FIT_LABEL_EDGE, FIT_LINE_OFF, FIT_LINE_WIDTH, PERSON_CM, placeFit, shownSize } from "./helpers/fit-scale";
import { isOptimizableImageHost } from "./helpers/image";
import { MaterialIcon } from "./helpers/primitives";
import { showroomString } from "./helpers/showroom-strings";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";
import { useVariantStore } from "./helpers/variant-store";

/** The frame, px: its height, the floor under the drawing, and the room kept over it for the labels. */
const FRAME_HEIGHT = 320;
const FLOOR = 58;
const TOP_ROOM = 48;

const TAG = "whitespace-nowrap rounded-full bg-bk-primary px-2.5 py-0.5 font-bk-body text-xs font-semibold text-bk-on-primary";

/** The drawing fades in once it is placed. */
const CSS = `
@keyframes bk-fit-in{from{opacity:0}}
[data-fit-frame] [data-fit-in]{animation:bk-fit-in .6s ease-out}
@media (prefers-reduced-motion:reduce){[data-fit-frame] [data-fit-in]{animation:none}}
`;

/** A number of centimetres, as the store writes it («230 سم»). */
function cm(n: number, locale: LocaleCode): string {
  return showroomString("cm", locale, { n: n.toLocaleString("en-US", { maximumFractionDigits: 1 }) });
}

/** A label centred on `at` px from the reading-start edge, kept inside a frame `frame` px wide. */
function centredOn(at: number, frame: number, rtl: boolean): CSSProperties {
  const edge = FIT_LABEL_EDGE;
  return rtl
    ? { right: at, translate: `clamp(calc(${edge + at - frame}px + 100%), 50%, ${at - edge}px)` }
    : { left: at, translate: `clamp(${edge - at}px, -50%, calc(${frame - edge - at}px - 100%))` };
}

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
  const [on, setOn] = useState(false);
  const frame = useRef<HTMLDivElement | null>(null);
  const personLabel = useRef<HTMLSpanElement | null>(null);
  const heightLabel = useRef<HTMLSpanElement | null>(null);
  const [measured, setMeasured] = useState<{ frame: number; person: number; height: number } | null>(null);
  useEffect(() => {
    const box = frame.current;
    const you = personLabel.current;
    const tall = heightLabel.current;
    if (!box || !you || !tall || typeof ResizeObserver === "undefined") return;
    // The labels' widths change with the picked size and once the fonts load.
    const ro = new ResizeObserver(() => setMeasured({ frame: box.clientWidth, person: you.offsetWidth, height: tall.offsetWidth }));
    ro.observe(box);
    ro.observe(you);
    ro.observe(tall);
    return () => ro.disconnect();
  }, []);

  const shown = shownSize(product, picks);
  if (!shown) return null;
  const { size, label } = shown;
  const place = measured
    ? placeFit(size, { width: measured.frame, height: FRAME_HEIGHT - FLOOR - TOP_ROOM }, measured)
    : null;
  const width = measured?.frame ?? 0;
  const image = preview ?? product.image_url ?? null;
  // The document is LTR in every locale: the rows take the reading
  // direction with a class, and the drawing is placed from the reading
  // side with `right` in Arabic.
  const rtl = readsRtl(locale);
  const from = (start: number): CSSProperties => (rtl ? { right: start } : { left: start });
  const widthText = showroomString("width", locale, { cm: cm(size.width_cm, locale) });
  const heightText = size.height_cm !== null ? showroomString("height", locale, { cm: cm(size.height_cm, locale) }) : "";
  const depthText = size.depth_cm !== null ? showroomString("depth", locale, { cm: cm(size.depth_cm, locale) }) : "";
  const summary = [showroomString("fit_alt", locale, { name, cm: PERSON_CM }), widthText, heightText, depthText]
    .filter(Boolean)
    .join(locale === "en" ? ", " : "، ");
  const caption = [showroomString("approx", locale), label ? showroomString("drawn_size", locale, { label }) : ""]
    .filter(Boolean)
    .join(" · ");
  const move = "transition-[left,right,width,height] duration-700 motion-reduce:transition-none";

  return (
    <section data-fit-preview className="px-4 py-bk-md">
      <style href="bk-fit-preview" precedence="bk-sections">
        {CSS}
      </style>
      <div className="mx-auto max-w-xl">
        <div className={cn("mb-2.5 flex items-center justify-between gap-3", rtl && "[direction:rtl]")}>
          {heading && <h2 className="font-bk-display text-lg font-semibold text-bk-ink">{heading}</h2>}
          <button
            type="button"
            data-fit-toggle
            onClick={() => setOn((m) => !m)}
            className={cn(
              "ms-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 font-bk-body text-[13px] font-semibold transition-colors duration-bk-fast",
              on ? "bg-bk-primary text-bk-on-primary" : "bg-bk-surface-alt text-bk-ink",
              PRESSABLE,
            )}
          >
            <MaterialIcon name="straighten" className="text-lg" />
            {showroomString(on ? "hide_sizes" : "show_sizes", locale)}
          </button>
        </div>
        <div
          ref={frame}
          role="img"
          aria-label={summary}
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
          {place && (
            <>
              {/* The person, 170 cm at the piece's scale. */}
              <span
                data-fit-person
                data-fit-in
                className={cn("absolute block text-bk-ink/25", move)}
                style={{ ...from(place.personStart), bottom: FLOOR, width: place.personWidth, height: place.personHeight }}
              >
                <svg viewBox="0 0 54 216" className="block size-full fill-current" preserveAspectRatio="none">
                  <circle cx="27" cy="16" r="14" />
                  <path d="M10 50c0-9 7-15 17-15s17 6 17 15v62c0 4-2 6-5 6v90c0 4-3 6-6 6s-5-2-5-6v-84h-2v84c0 4-2 6-5 6s-6-2-6-6v-90c-3 0-5-2-5-6z" />
                </svg>
              </span>
              {/* The piece, its width and height to scale. */}
              <span
                data-fit-piece
                data-fit-in
                className={cn("absolute block", move)}
                style={{ ...from(place.pieceStart), bottom: FLOOR, width: place.pieceWidth, height: place.pieceHeight }}
              >
                {image && (
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 70vw, 420px"
                    unoptimized={!isOptimizableImageHost(image)}
                    className="object-contain object-bottom drop-shadow-[0_16px_10px_color-mix(in_srgb,var(--bk-ink)_20%,transparent)]"
                  />
                )}
              </span>
              {/* The width line under the piece, the height line on its far side
                  (scaled in with `transform` in the storefront's Tailwind, `scale` in the editor's). */}
              <span
                data-fit-in
                className={cn(
                  "absolute h-3 border-x-2 border-bk-primary transition-[left,right,width,transform,scale] duration-700 motion-reduce:transition-none",
                  on ? "scale-x-100" : "scale-x-0",
                )}
                style={{ ...from(place.pieceStart), width: place.pieceWidth, bottom: FLOOR - 24 }}
              >
                <span className="absolute inset-x-0 top-[5px] h-0.5 bg-bk-primary" />
              </span>
              <span
                data-fit-in
                className={cn(
                  "absolute origin-bottom border-y-2 border-bk-primary transition-[left,right,height,transform,scale] duration-700 motion-reduce:transition-none",
                  on ? "scale-y-100" : "scale-y-0",
                )}
                style={{ ...from(place.pieceStart + place.pieceWidth + FIT_LINE_OFF), width: FIT_LINE_WIDTH, height: place.pieceHeight, bottom: FLOOR }}
              >
                <span className="absolute inset-y-0 left-[5px] w-0.5 bg-bk-primary" />
              </span>
              <span
                data-fit-width
                data-fit-in
                className={cn("absolute transition-opacity duration-500 motion-reduce:transition-none", TAG, on ? "opacity-100" : "opacity-0")}
                style={{ ...centredOn(place.pieceStart + place.pieceWidth / 2, width, rtl), bottom: 8 }}
              >
                {widthText}
              </span>
            </>
          )}
          {/* Measured before the drawing is placed, so always rendered; seen once placed. */}
          <span
            ref={personLabel}
            data-fit-you
            data-fit-in={place ? "" : undefined}
            className="absolute whitespace-nowrap font-bk-body text-[11.5px] font-semibold text-bk-ink-soft"
            style={place ? { ...centredOn(place.personStart + place.personWidth / 2, width, rtl), bottom: FLOOR + place.personHeight + 6 } : { visibility: "hidden" }}
          >
            {showroomString("you", locale, { cm: PERSON_CM })}
          </span>
          <span
            ref={heightLabel}
            data-fit-height
            data-fit-in={place ? "" : undefined}
            className={cn("absolute transition-opacity duration-500 motion-reduce:transition-none", TAG, on ? "opacity-100" : "opacity-0")}
            style={place ? { ...centredOn(place.heightLineAt, width, rtl), bottom: FLOOR + place.pieceHeight + 8 } : { visibility: "hidden" }}
          >
            {heightText}
          </span>
        </div>
        <div className={cn("mt-2 flex min-h-[22px] items-center justify-between gap-3", rtl && "[direction:rtl]")}>
          <p data-fit-label className="font-bk-body text-xs font-medium text-bk-ink-soft">
            {caption}
          </p>
          {depthText && (
            <span
              aria-hidden
              data-fit-depth
              className={cn("shrink-0 transition-opacity duration-500 motion-reduce:transition-none", TAG, on ? "opacity-100" : "opacity-0")}
            >
              {depthText}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
