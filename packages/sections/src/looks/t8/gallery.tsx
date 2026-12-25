"use client";

// The photos of a product in one of these looks' frames: a row to swipe with
// a finger, small photos to jump, and the photo of a colour or size picked
// beside it brought forward. Each frame draws its own small photos.

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { ClipStage } from "../../helpers/clip-mark";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { useVariantStore } from "../../helpers/variant-store";
import type { Product } from "../../types";
import { FillPhoto } from "../t3/shared";
import { say } from "./say";

export interface FrameProps {
  productId: string;
  name: string;
  photos: string[];
  variantPhotos: Record<string, string>;
  clip: Product["clip"];
  /** The price as the look writes it, for a frame that shows one. */
  price: string;
  locale: LocaleCode;
}

export interface Gallery {
  list: string[];
  at: number;
  go: (i: number) => void;
  track: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}

export function useGallery({ productId, photos, variantPhotos, locale }: FrameProps): Gallery {
  const preview = useVariantStore((s) => s.preview[productId] ?? null);
  const chosen = useVariantStore((s) => s.selected[productId] ?? null);
  const lead = (chosen && variantPhotos[chosen]) || preview;
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    if (lead) track.current?.scrollTo({ left: 0, behavior: "smooth" });
  }, [lead]);

  return {
    list: lead ? [lead, ...photos.filter((u) => u !== lead)] : photos,
    at,
    track,
    go: (i) => {
      const el = track.current;
      el?.scrollTo({ left: el.clientWidth * i * (readsRtl(locale) ? -1 : 1), behavior: "smooth" });
    },
    onScroll: () => {
      const el = track.current;
      if (el) setAt(Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)));
    },
  };
}

/** The row itself; it fills the box a frame gives it. */
export function Track({ gallery: g, p, sizes, className }: { gallery: Gallery; p: FrameProps; sizes: string; className?: string }) {
  return (
    <div ref={g.track} onScroll={g.onScroll} className={cn("hide-scrollbar absolute inset-0 flex snap-x snap-mandatory overflow-x-auto", readsRtl(p.locale) && "[direction:rtl]", className)}>
      {g.list.map((src, i) => (
        <div key={src} className="relative h-full w-full shrink-0 snap-center overflow-hidden bg-bk-surface-alt">
          <FillPhoto src={src} alt={i === 0 ? p.name : ""} priority={i === 0} sizes={sizes} />
          {src === p.photos[0] && <ClipStage product={{ clip: p.clip }} locale={p.locale} />}
        </div>
      ))}
    </div>
  );
}

/** One small photo that jumps to its big one. */
export function Jump({ gallery: g, i, locale, className, children }: { gallery: Gallery; i: number; locale: LocaleCode; className: string; children?: ReactNode }) {
  return (
    <button type="button" onClick={() => g.go(i)} aria-label={say(locale, `صورة ${i + 1}`, `Photo ${i + 1}`, `وێنەی ${i + 1}`)} aria-current={i === g.at} className={cn("relative shrink-0 overflow-hidden", className)}>
      <FillPhoto src={g.list[i]} sizes="96px" />
      {children}
    </button>
  );
}
