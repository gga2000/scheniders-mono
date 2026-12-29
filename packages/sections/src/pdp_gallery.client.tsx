// =====================================================================
// Section — pdp_gallery
// =====================================================================
// Product image gallery for the PDP. Renders the main image plus
// thumbnails / carousel / grid depending on the chosen layout. Supports
// click-to-zoom on the main image. Pulls images from
// `ctx.product.image_url` + `ctx.product.images` + `ctx.product.gallery_urls`.
//
// P2-30 hardening (other templates' PDP):
//   - every `next/image` carries `unoptimized={!isOptimizableImageHost()}`
//     so a merchant image on a non-allowlisted host no longer throws and
//     silently drops the whole section;
//   - zoom is a native `<dialog>` (focus trap + Escape for free, close
//     button, backdrop click, scroll lock) whose image is rendered at 2×
//     the viewport inside an `overflow:auto` pan area so mobile can
//     actually zoom;
//   - labels are localised (ar / en, ku → ar) instead of English-only;
//   - the main image is only wrapped in a `<button>` when zoom is on;
//   - the grid reveals "+N" instead of silently slicing to six.
// New props are additive with defaults so other templates are unchanged.
// =====================================================================
// Client half of `pdp_gallery` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./pdp_gallery.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { BentoCard, Sticker } from "./helpers/primitives";
import { productTint } from "./helpers/product-tint";
import { useVariantStore } from "./helpers/variant-store";
import { formatCount, formatPrice } from "./helpers/format";
import type { CountForms } from "./helpers/format";
import { isOptimizableImageHost } from "./helpers/image";
import { chromeString } from "./helpers/chrome-strings";
import { cn } from "./helpers/utils";
import { ClipStage } from "./helpers/clip-mark";
import { NameLetter } from "./helpers/name-letter";
import { readsRtl } from "./helpers/reading";
import { ZoomDialog } from "./helpers/zoom-dialog";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./pdp_gallery";
import { gatherImages, label, Wipe, WipeStyle } from "./pdp_gallery.parts";
import { GalleryStage } from "./pdp_gallery.stage.lazy";

const CAROUSEL_TRACK =
  "flex gap-bk-sm overflow-x-auto px-4 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const STACKED_FRAME = "p-0 overflow-hidden relative mx-auto w-full max-w-xl";
const THUMB_RAIL =
  "mt-bk-sm flex gap-bk-xs overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** Tiles shown before the grid collapses the rest behind "+N". */
const GRID_VISIBLE = 6;

const LOW_STOCK_FORMS: Record<LocaleCode, CountForms> = {
  ar: {
    one: "آخر قطعة",
    two: "آخر قطعتين",
    few: "آخر {count} قطع",
    many: "آخر {count} قطعة",
    other: "آخر {count} قطعة",
  },
  en: { one: "Last {count} in stock", other: "Last {count} in stock" },
  ku: { other: "تەنها {count} دانە ماوە" },
};

const MORE_IMAGES_FORMS: Record<LocaleCode, CountForms> = {
  ar: {
    one: "عرض صورة إضافية",
    two: "عرض صورتين إضافيتين",
    few: "عرض {count} صور إضافية",
    many: "عرض {count} صورة إضافية",
    other: "عرض {count} صورة إضافية",
  },
  en: { one: "Show {count} more image", other: "Show {count} more images" },
  ku: { other: "{count} وێنەی تر ببینە" },
};

function lowStockLabel(count: number, locale: LocaleCode): string {
  return formatCount(count, locale, LOW_STOCK_FORMS[locale]);
}

function moreImagesLabel(count: number, locale: LocaleCode): string {
  return formatCount(count, locale, MORE_IMAGES_FORMS[locale]);
}

/* ─── Frame ratio ───────────────────────────────────────────────────── */

const ASPECT_CLASS: Record<Props["aspect"], string> = {
  square: "aspect-square",
  portrait: "aspect-[4/5]",
  auto: "",
};

/**
 * One product image inside a fixed- or natural-ratio frame. Fixed ratios
 * use `fill`; `auto` renders an intrinsic-size image so the frame follows
 * the picture. `unoptimized` is decided per host — never assume the
 * merchant's CDN is in `remotePatterns`.
 */
function FramedImage({
  src,
  alt,
  aspect,
  sizes,
  fit,
  priority,
}: {
  src: string;
  alt: string;
  aspect: Props["aspect"];
  sizes: string;
  fit: "cover" | "contain";
  priority?: boolean;
}) {
  const unoptimized = !isOptimizableImageHost(src);
  if (aspect === "auto") {
    return (
      <Image
        src={src}
        alt={alt}
        width={1200}
        height={1200}
        sizes={sizes}
        unoptimized={unoptimized}
        priority={priority}
        className="block h-auto w-full"
      />
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      unoptimized={unoptimized}
      priority={priority}
      className={fit === "cover" ? "object-cover" : "object-contain"}
    />
  );
}

/* ─── Render ────────────────────────────────────────────────────────── */

export function PdpGalleryRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: ClientSectionContext;
}) {
  // A colour picked on the page (pdp_variants "axes") leads the gallery
  // with that colour's photo; a full choice leads with the variant's own.
  const productId = ctx.product?.id ?? "";
  const preview = useVariantStore((s) => s.preview[productId] ?? null);
  const selectedId = useVariantStore((s) => s.selected[productId] ?? null);
  const lead = ctx.product?.variants?.find((v) => v.id === selectedId)?.image_url ?? preview;
  const images = useMemo(() => {
    const base = gatherImages(ctx.product);
    return lead ? [lead, ...base.filter((u) => u !== lead)] : base;
  }, [ctx.product, lead]);
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (lead) setActive(0);
  }, [lead]);
  const [zoomed, setZoomed] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (active >= images.length) setActive(0);
  }, [active, images.length]);

  if (!ctx.product || (images.length === 0 && !props.letter_without_photo)) return null;

  const locale = ctx.runtime.locale;
  const productName = ctx.product.name ?? "";
  const product = ctx.product;
  const compareAt = product.compare_at_price;
  const savings =
    compareAt != null && compareAt > product.price
      ? compareAt - product.price
      : 0;
  const stockLeft =
    (product.stock_quantity ?? 0) - (product.reserved_quantity ?? 0);
  const aspectClass = ASPECT_CLASS[props.aspect];
  const stage = props.stage_tint ? { backgroundColor: productTint(product) } : undefined;
  if (props.look === "stage" && props.layout === "stacked") {
    return (
      <GalleryStage key={product.id} props={props} product={product} lead={lead ?? null} inStock={stockLeft > 0} locale={locale} />
    );
  }
  // The plain look reads from the reader's side: the document is LTR in
  // every locale, so the rows take a right-to-left direction in Arabic.
  const plain = props.look !== undefined;
  const readingDir = plain && readsRtl(locale) ? "[direction:rtl]" : undefined;
  // Overlay stickers for the main (stacked) image: a "Save X" sale flag, a
  // low-stock urgency flag, or a sold-out flag.
  const overlayStickers = (
    <>
      {savings > 0 && (
        <div className="absolute top-3 right-3 z-10">
          <Sticker bg="pink" rotate={-6} size="sm">
            {label("save", locale)}
            <bdi>{formatPrice(savings, locale)}</bdi>
          </Sticker>
        </div>
      )}
      {stockLeft > 0 && stockLeft <= props.low_stock_threshold && (
        <div className="absolute bottom-3 left-3 z-10">
          <Sticker bg="lilac" rotate={3} size="xs">
            {lowStockLabel(stockLeft, locale)}
          </Sticker>
        </div>
      )}
      {stockLeft <= 0 && (
        <div className="absolute bottom-3 left-3 z-10">
          <Sticker bg="ink" rotate={3} size="xs">
            {label("sold_out", locale)}
          </Sticker>
        </div>
      )}
    </>
  );

  if (images.length === 0) {
    return (
      <section className="px-4 py-6">
        <BentoCard bg="white" style={stage} size="md" className={cn(STACKED_FRAME, aspectClass || ASPECT_CLASS.square)}>
          <NameLetter name={productName} />
          {stockLeft > 0 && <ClipStage product={product} locale={locale} />}
          {plain ? null : overlayStickers}
        </BentoCard>
      </section>
    );
  }

  if (props.layout === "grid") {
    const hidden = showAll ? 0 : Math.max(0, images.length - GRID_VISIBLE);
    const visible = hidden > 0 ? images.slice(0, GRID_VISIBLE) : images;
    return (
      <section className="px-4 py-6">
        <div className="grid grid-cols-2 gap-bk-sm md:gap-bk-md">
          {visible.map((src, i) => {
            const isMoreTile = hidden > 0 && i === visible.length - 1;
            const tile = (
              <BentoCard
                key={`${i}-${src}`}
                bg="white"
                style={stage}
                size="sm"
                className={cn("p-0 overflow-hidden relative", aspectClass)}
              >
                <FramedImage
                  src={src}
                  alt={productName}
                  aspect={props.aspect}
                  sizes="(max-width: 768px) 50vw, 25vw"
                  fit="cover"
                />
                {i === 0 && stockLeft > 0 && <ClipStage product={product} locale={locale} />}
                {isMoreTile && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 z-10 flex items-center justify-center font-display text-3xl font-black"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--bk-ink, #1a1a1a) 60%, transparent)",
                      color: "var(--bk-surface, #ffffff)",
                    }}
                  >
                    +{hidden}
                  </span>
                )}
              </BentoCard>
            );
            if (!isMoreTile) return tile;
            return (
              <button
                key={`more-${i}-${src}`}
                type="button"
                onClick={() => setShowAll(true)}
                aria-label={moreImagesLabel(hidden, locale)}
                className="block w-full text-start focus-visible:outline-none focus-visible:ring-2 ring-bk-focus ring-offset-2"
              >
                {tile}
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  if (props.layout === "carousel") {
    return (
      <section className="py-6">
        {lead && <WipeStyle />}
        <div
          className={
            plain
              ? cn(CAROUSEL_TRACK, readingDir)
              : CAROUSEL_TRACK
          }
        >
          {images.map((src, i) => (
            <BentoCard
              key={`${i}-${src}`}
              bg="white"
              style={stage}
              size="md"
              className={cn(
                "p-0 overflow-hidden shrink-0 snap-center w-[85%] md:w-[55%] lg:w-[45%] relative",
                aspectClass,
              )}
            >
              {i === 0 && stockLeft > 0 && <ClipStage product={product} locale={locale} />}
              <Wipe key={src} on={i === 0 && lead === src} auto={props.aspect === "auto"}>
                <FramedImage
                  src={src}
                  alt={productName}
                  aspect={props.aspect}
                  sizes="(max-width: 768px) 85vw, 45vw"
                  fit="cover"
                />
              </Wipe>
            </BentoCard>
          ))}
        </div>
      </section>
    );
  }

  // Stacked — main image with optional thumbnail rail.
  const mainSrc = images[active] ?? images[0];
  const mainImage = (
    <Wipe key={mainSrc} on={lead === mainSrc} auto={props.aspect === "auto"}>
    <FramedImage
      src={mainSrc}
      alt={productName}
      aspect={props.aspect}
      sizes="(max-width: 640px) 100vw, 576px"
      // object-contain so portrait/landscape product shots show in full
      // (no crop) on the white card; sizes matches the constrained slot
      // so next/image fetches a sharp asset rather than under-fetching.
      fit="contain"
      priority
    />
    </Wipe>
  );
  return (
    <section className="px-4 py-6">
      {lead && <WipeStyle />}
      <BentoCard
        bg="white"
        style={stage}
        size="md"
        className={cn(STACKED_FRAME, aspectClass)}
      >
        {props.show_zoom ? (
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="block w-full h-full relative cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 ring-bk-focus ring-inset"
            aria-label={label("zoom_image", locale)}
          >
            {mainImage}
          </button>
        ) : (
          <div className="block w-full h-full relative">{mainImage}</div>
        )}
        {active === 0 && stockLeft > 0 && <ClipStage product={product} locale={locale} />}
        {plain ? null : overlayStickers}
      </BentoCard>
      {props.show_thumbnails && images.length > 1 && (
        <div className={plain ? cn(THUMB_RAIL, "mx-auto max-w-xl", readingDir) : THUMB_RAIL}>
          {images.map((src, i) => (
            <button
              key={`${i}-${src}`}
              type="button"
              onClick={() => setActive(i)}
              className="shrink-0 w-16 h-16 md:w-20 md:h-20 overflow-hidden relative focus-visible:outline-none focus-visible:ring-2 ring-bk-focus ring-offset-2"
              style={{
                border:
                  "var(--bk-border-thickness, 3px) solid " +
                  (i === active
                    ? "var(--bk-primary, #ff5a8a)"
                    : plain
                      ? "var(--bk-divider, rgb(26 26 26 / 0.15))"
                      : "var(--bk-ink, #1a1a1a)"),
                borderRadius: "var(--bk-radius-input, 0.75rem)",
                boxShadow:
                  i === active
                    ? "0 0 0 3px color-mix(in srgb, var(--bk-primary, #ff5a8a) 30%, transparent)"
                    : undefined,
              }}
              aria-label={label("view_image", locale).replace(
                "{n}",
                String(i + 1),
              )}
              aria-pressed={i === active}
            >
              <Image
                src={src}
                alt=""
                fill
                sizes="(max-width: 768px) 64px, 80px"
                unoptimized={!isOptimizableImageHost(src)}
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
      {props.show_zoom && (
        <ZoomDialog
          src={mainSrc}
          alt={label("zoomed_image_of", locale).replace("{name}", productName)}
          open={zoomed}
          onClose={() => setZoomed(false)}
          closeLabel={chromeString("close", locale)}
        />
      )}
    </section>
  );
}
