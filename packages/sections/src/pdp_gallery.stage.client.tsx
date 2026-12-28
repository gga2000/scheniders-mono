"use client";

// =====================================================================
// pdp_gallery — look "stage": one frame the photos slide through
// =====================================================================
// On a phone the photos change with a swipe, on a computer with the arrows
// at the frame's sides, and on both with the small photos under it. A photo
// of any shape shows whole, its own ground carried on to the frame's edges
// (helpers/whole-photo), so the frame takes whatever shape the page gives it:
// a page with the photo beside the price can make it as tall as the window.
//
// Only the photo on show and the ones beside it are drawn: a product with ten
// photos costs a phone two.
// =====================================================================

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { fillCount, VIEWER_STRINGS } from "./image-gallery-viewer-strings";
import { chromeString } from "./helpers/chrome-strings";
import { ClipStage } from "./helpers/clip-mark";
import { isOptimizableImageHost } from "./helpers/image";
import { NameLetter } from "./helpers/name-letter";
import { MaterialIcon } from "./helpers/primitives";
import { productTint } from "./helpers/product-tint";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";
import { WholePhoto } from "./helpers/whole-photo";
import type { Props } from "./pdp_gallery";
import { gatherImages, label, Wipe, WipeStyle, ZoomDialog } from "./pdp_gallery.parts";
import type { Product } from "./types";

const NO_BAR = "[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** The picked colour's photo first. One the product's own photos do not have
 *  takes the place of another colour's: a black phone has no orange one beside it. */
function withPicked(own: string[], lead: string | null, variants: Product["variants"]): string[] {
  if (!lead) return own;
  const colours = own.includes(lead) ? [] : (variants ?? []).map((v) => v.image_url);
  return [lead, ...own.filter((src) => src !== lead && !colours.includes(src))];
}

export function GalleryStage({
  props,
  product,
  lead,
  inStock,
  locale,
}: {
  props: Props;
  product: Product;
  /** The photo of the colour the shopper picked. */
  lead: string | null;
  inStock: boolean;
  locale: LocaleCode;
}) {
  const own = useMemo(() => gatherImages(product), [product]);
  const images = useMemo(() => withPicked(own, lead, product.variants), [own, lead, product.variants]);
  const track = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [onShow, setOnShow] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const last = Math.max(images.length - 1, 0);
  const at = Math.min(onShow, last);
  const rtl = readsRtl(locale);
  const words = VIEWER_STRINGS[locale === "en" ? "en" : "ar"];
  const name = product.name ?? "";
  // By the product's own photos, so the row neither comes nor goes under the
  // finger that picks a colour below it.
  const thumbs = props.show_thumbnails && own.length > 1;

  // A picked colour's photo comes in at the head of the row.
  useEffect(() => {
    if (!lead) return;
    setOnShow(0);
    track.current?.scrollTo?.({ left: 0, behavior: "instant" });
  }, [lead]);

  // The small photo of the one on show stays in sight, without moving the page.
  useEffect(() => {
    const row = rail.current;
    const small = row?.children[at];
    if (!row || !(small instanceof HTMLElement)) return;
    row.scrollTo?.({ left: small.offsetLeft - (row.clientWidth - small.clientWidth) / 2 });
  }, [at]);

  const show = (i: number) => {
    const row = track.current;
    if (!row) return;
    // The next photo slides in; one further off appears, without the ones between running past.
    const far = Math.abs(i - at) > 1;
    if (far) setOnShow(i);
    row.scrollTo?.({ left: (rtl ? -i : i) * row.clientWidth, behavior: far ? "instant" : "auto" });
  };

  const arrow = (step: 1 | -1) => (
    <button
      type="button"
      onClick={() => show(at + step)}
      disabled={step === 1 ? at === last : at === 0}
      aria-label={step === 1 ? words.next : words.prev}
      className={cn(
        "pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-bk-surface-alt text-bk-ink shadow-md focus-visible:outline-none focus-visible:ring-2 ring-bk-focus disabled:invisible",
        PRESSABLE,
      )}
    >
      <MaterialIcon name={(step === 1) === rtl ? "chevron_left" : "chevron_right"} className="text-2xl" />
    </button>
  );

  return (
    <section className="px-4 py-6">
      {lead && <WipeStyle />}
      <div
        data-gallery-stage=""
        className={cn(
          "relative mx-auto w-full max-w-xl overflow-hidden rounded-bk-card bg-bk-surface-alt",
          props.aspect === "portrait" ? "aspect-[4/5]" : "aspect-square",
        )}
        style={props.stage_tint ? { backgroundColor: productTint(product) } : undefined}
      >
        {images.length === 0 && (
          <>
            <NameLetter name={name} />
            {inStock && <ClipStage product={product} locale={locale} />}
          </>
        )}
        <div
          ref={track}
          onScroll={(e) => {
            const row = e.currentTarget;
            // Counted from the reader's side: a right-to-left row scrolls below zero.
            if (row.clientWidth > 0) setOnShow(Math.round(Math.abs(row.scrollLeft) / row.clientWidth));
          }}
          className={cn(
            "flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth",
            NO_BAR,
            rtl && "[direction:rtl]",
          )}
        >
          {images.map((src, i) => {
            const photo = Math.abs(i - at) <= 1 && (
              <Wipe on={i === 0 && lead === src} auto={false}>
                <WholePhoto src={src} alt={name} sizes="(max-width: 1023px) 100vw, 832px" priority={i === 0} crop={0.12} />
              </Wipe>
            );
            return (
              <div key={src} inert={i !== at || undefined} className="relative h-full w-full shrink-0 snap-center overflow-hidden">
                {props.show_zoom ? (
                  <button
                    type="button"
                    onClick={() => setZoomed(true)}
                    aria-label={label("zoom_image", locale)}
                    className="absolute inset-0 block cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 ring-bk-focus ring-inset"
                  >
                    {photo}
                  </button>
                ) : (
                  photo
                )}
                {i === 0 && inStock && <ClipStage product={product} locale={locale} />}
              </div>
            );
          })}
        </div>
        {images.length > 1 && (
          <div
            className={cn(
              "pointer-events-none absolute inset-x-4 top-1/2 z-10 hidden -translate-y-1/2 justify-between lg:flex",
              rtl && "flex-row-reverse",
            )}
          >
            {arrow(-1)}
            {arrow(1)}
          </div>
        )}
        {images.length > 1 && !thumbs && (
          <span
            data-gallery-count=""
            className={cn(
              "absolute bottom-3 z-10 rounded-full bg-bk-ink px-3 py-1 font-bk-body text-xs font-bold tabular-nums text-bk-surface [unicode-bidi:plaintext]",
              rtl ? "left-3" : "right-3",
            )}
          >
            {fillCount(words.counter, at + 1, images.length)}
          </span>
        )}
      </div>
      {thumbs && (
        <div
          ref={rail}
          data-gallery-thumbs=""
          className={cn("relative mx-auto mt-bk-sm flex max-w-xl gap-bk-xs overflow-x-auto", NO_BAR, rtl && "[direction:rtl]")}
        >
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => show(i)}
              aria-label={label("view_image", locale).replace("{n}", String(i + 1))}
              aria-pressed={i === at}
              className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-bk-input focus-visible:outline-none md:h-20 md:w-20"
            >
              <Image src={src} alt="" fill sizes="80px" unoptimized={!isOptimizableImageHost(src)} className="object-cover" />
              {/* Inside the photo's edge: the row clips whatever stands out of it. */}
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-[inherit] outline-[var(--bk-focus-ring)] transition-shadow duration-bk-fast group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 motion-reduce:transition-none"
                style={i === at ? { boxShadow: "inset 0 0 0 3px var(--bk-ink), inset 0 0 0 5px var(--bk-surface)" } : undefined}
              />
            </button>
          ))}
        </div>
      )}
      {props.show_zoom && images.length > 0 && (
        <ZoomDialog
          src={images[at]}
          alt={label("zoomed_image_of", locale).replace("{name}", name)}
          open={zoomed}
          onClose={() => setZoomed(false)}
          closeLabel={chromeString("close", locale)}
        />
      )}
    </section>
  );
}
