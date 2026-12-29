"use client";

// What every layout of the product gallery is made of: its labels, the
// product's photos in order and the wipe a picked colour comes in with. Shared by `pdp_gallery.client.tsx` and `pdp_gallery.stage.client.tsx`.

import type { ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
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
