"use client";

// What every layout of the product gallery is made of: its labels, its zoom
// window, the product's photos in order and the wipe a picked colour comes in
// with. Shared by `pdp_gallery.client.tsx` and `pdp_gallery.stage.client.tsx`.

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "./helpers/primitives";
import { isOptimizableImageHost } from "./helpers/image";
import { cn } from "./helpers/utils";
import type { SectionRenderContext } from "./_types";

/* ─── Localised labels ──────────────────────────────────────────────── */

const LABELS = {
  zoom_image: { ar: "تكبير الصورة", en: "Zoom image", ku: "وێنەکە گەورە بکە" },
  view_image: { ar: "عرض الصورة {n}", en: "View image {n}", ku: "وێنەی {n} ببینە" },
  zoomed_image_of: {
    ar: "صورة مكبّرة لـ {name}",
    en: "Zoomed image of {name}",
    ku: "وێنەی گەورەکراوی {name}",
  },
  save: { ar: "وفّر ", en: "Save ", ku: "پاشەکەوت " },
  sold_out: { ar: "نفد المخزون", en: "Sold Out", ku: "لە کۆگا نەماوە" },
} as const;

type LabelKey = keyof typeof LABELS;

export function label(key: LabelKey, locale: LocaleCode): string {
  return LABELS[key][locale];
}

/* ─── Zoom dialog ───────────────────────────────────────────────────── */

/**
 * Native `<dialog>` zoom: `showModal()` gives focus trapping + Escape;
 * a click on the backdrop (the dialog element itself) closes; the page
 * scroll is locked while open. The image is laid out at twice the
 * viewport's smaller side inside a pan area that allows both scrolling
 * and pinch-zoom, so a phone can actually inspect the product.
 */
export function ZoomDialog({
  src,
  alt,
  open,
  onClose,
  closeLabel,
}: {
  src: string;
  alt: string;
  open: boolean;
  onClose: () => void;
  closeLabel: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      const prev = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      return () => {
        document.documentElement.style.overflow = prev;
      };
    }
    if (dialog.open) dialog.close();
    return undefined;
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={alt}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-bk-ink/85"
    >
      {open && (
        <div className="relative h-full w-full">
          <div
            className="h-full w-full overflow-auto overscroll-contain"
            style={{ touchAction: "pan-x pan-y pinch-zoom" }}
          >
            <Image
              src={src}
              alt={alt}
              width={1600}
              height={1600}
              sizes="200vw"
              unoptimized={!isOptimizableImageHost(src)}
              className="block h-auto max-w-none"
              style={{ width: "200vmin" }}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="absolute end-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full shadow-md focus-visible:outline-none focus-visible:ring-2 ring-bk-focus"
            style={{
              backgroundColor: "var(--bk-surface, #ffffff)",
              color: "var(--bk-ink, #1a1a1a)",
            }}
          >
            <MaterialIcon name="close" />
          </button>
        </div>
      )}
    </dialog>
  );
}

/* ─── Data ──────────────────────────────────────────────────────────── */

export function gatherImages(product: SectionRenderContext["product"]): string[] {
  if (!product) return [];
  const primary = product.image_url ? [product.image_url] : [];
  const rest = Array.isArray(product.images) ? product.images : [];
  // products.gallery_urls (jsonb import-time gallery) — typed string[], but
  // guard element shape anyway: builder previews may feed looser data.
  const gallery = Array.isArray(product.gallery_urls)
    ? product.gallery_urls.filter((u): u is string => typeof u === "string")
    : [];
  // Dedupe while preserving order.
  const seen = new Set<string>();
  const all: string[] = [];
  for (const url of [...primary, ...rest, ...gallery]) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    all.push(url);
  }
  return all;
}

/* ─── Stage ─────────────────────────────────────────────────────────── */

/** A photo of the stage: how wide it gets, and how much of it may be cut off
 *  for it to stand larger there. */
export const STAGE = { sizes: "(max-width: 1023px) 100vw, 832px", crop: 0.135 } as const;

/* ─── Colour wipe ───────────────────────────────────────────────────── */

/** A newly picked colour paints itself up from the foot of the photo, and the
 *  photo it comes in over fades; with reduced motion it fades in instead. */
const WIPE_CSS = `
@keyframes bk-colour-wipe{from{clip-path:circle(0% at 50% 100%)}to{clip-path:circle(150% at 50% 100%)}}
@keyframes bk-colour-fade{from{opacity:0}to{opacity:1}}
@keyframes bk-colour-out{to{opacity:0}}
.bk-colour-wipe{animation:bk-colour-wipe .7s cubic-bezier(.2,.8,.2,1) both}
.bk-colour-out{animation:bk-colour-out .35s .25s ease both}
@media (prefers-reduced-motion:reduce){.bk-colour-wipe{animation:bk-colour-fade .2s ease both}}
`;

/** Wraps the lead photo so the wipe can run on it; any other photo renders
 *  as it always has. Keyed by the photo at the call site, so a new colour
 *  restarts the wipe. */
export function Wipe({ on, auto, children }: { on: boolean; auto: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return <span className={cn(auto ? "block" : "absolute inset-0 block", "bk-colour-wipe")}>{children}</span>;
}

export function WipeStyle() {
  return (
    <style href="bk-colour-wipe" precedence="bk-sections">
      {WIPE_CSS}
    </style>
  );
}
