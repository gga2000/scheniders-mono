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

/** One small place of a frame: the photo it stands for, and what a press on it does. */
export interface Place {
  photo: number;
  on: boolean;
  /** How many photos wait behind it, in the place that stands for the rest. */
  more: number;
  press: () => void;
}

/** The places of a frame that has room for only so many. With more photos the
 *  last place stands for all the rest, and every press on it brings the next. */
export function placesOf(g: Pick<Gallery, "list" | "at" | "go">, room: number): Place[] {
  const count = g.list.length;
  const own = count > room ? room - 1 : count;
  const places = Array.from({ length: own }, (_, i) => ({ photo: i, on: i === g.at, more: 0, press: () => g.go(i) }));
  if (own === count) return places;
  const photo = Math.max(own, g.at);
  return [...places, { photo, on: photo === g.at, more: count - 1 - photo, press: () => g.go(g.at < own ? own : (g.at + 1) % count) }];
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
export function Jump({ gallery: g, place, locale, className, children }: { gallery: Gallery; place: Place; locale: LocaleCode; className: string; children?: ReactNode }) {
  return (
    <button type="button" onClick={place.press} {...namesPhoto(place.photo, place.on, locale)} className={cn("relative shrink-0 overflow-hidden", className)}>
      <FillPhoto src={g.list[place.photo]} sizes="96px" />
      {children}
    </button>
  );
}

/** What a button for this photo is called, and whether it is the one on show. */
export const namesPhoto = (photo: number, on: boolean, locale: LocaleCode) => ({ "aria-label": say(locale, `صورة ${photo + 1}`, `Photo ${photo + 1}`, `وێنەی ${photo + 1}`), "aria-current": on });
