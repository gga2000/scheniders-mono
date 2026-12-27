"use client";

// The photos of a product scene: a swipe on a phone, a tall still on a
// computer, with small photos to jump. A colour or size picked beside it
// brings its own photo forward.

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { ClipStage } from "../../helpers/clip-mark";
import { NameLetter } from "../../helpers/name-letter";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { useVariantStore } from "../../helpers/variant-store";
import type { Product } from "../../types";
import { FillPhoto, say } from "../t3/shared";

export function SceneGallery({
  productId,
  name,
  photos,
  variantPhotos,
  photoClassName,
  stillClassName,
  thumbClassName,
  footClassName,
  clip,
  locale,
}: {
  productId: string;
  name: string;
  photos: string[];
  variantPhotos: Record<string, string>;
  photoClassName: string;
  /** How tall the photo stands on a computer. */
  stillClassName: string;
  thumbClassName: string;
  /** Where the small photos stand on a phone: clear of the buying sheet, which
   *  may cover the photo's foot. */
  footClassName: string;
  clip: Product["clip"];
  locale: LocaleCode;
}) {
  const preview = useVariantStore((s) => s.preview[productId] ?? null);
  const chosen = useVariantStore((s) => s.selected[productId] ?? null);
  const lead = (chosen && variantPhotos[chosen]) || preview;
  const list = lead ? [lead, ...photos.filter((u) => u !== lead)] : photos;
  const [at, setAt] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const rtl = readsRtl(locale);

  useEffect(() => {
    if (lead) trackRef.current?.scrollTo({ left: 0, behavior: "smooth" });
  }, [lead]);

  if (list.length === 0)
    return (
      <div className={cn("relative aspect-[4/3] w-full bg-bk-surface-alt lg:sticky lg:top-0 lg:aspect-auto lg:self-start", stillClassName)}>
        <div className={cn("absolute inset-x-0 top-0 lg:bottom-0", footClassName)}>
          <NameLetter name={name} />
        </div>
      </div>
    );
  const go = (i: number) => {
    const el = trackRef.current;
    el?.scrollTo({ left: el.clientWidth * i * (rtl ? -1 : 1), behavior: "smooth" });
  };

  return (
    <div className={cn("relative [direction:ltr] lg:sticky lg:top-0 lg:self-start", stillClassName)}>
      <div
        ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setAt(Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)));
        }}
        className={cn("hide-scrollbar relative flex w-full snap-x snap-mandatory overflow-x-auto lg:aspect-auto lg:h-full", photoClassName, rtl && "[direction:rtl]")}
      >
        {list.map((src, i) => (
          <div key={src} className="relative h-full w-full shrink-0 snap-center overflow-hidden bg-bk-surface-alt">
            <FillPhoto src={src} alt={i === 0 ? name : ""} priority={i === 0} sizes="(min-width:1024px) 53vw, 100vw" />
            {src === photos[0] && <ClipStage product={{ clip }} locale={locale} />}
          </div>
        ))}
      </div>
      {list.length > 1 && (
        <div className={cn("absolute inset-x-0 flex gap-2 px-5 lg:bottom-6 lg:px-8", footClassName, rtl && "flex-row-reverse")}>
          {list.slice(0, 5).map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => go(i)}
              aria-label={say(locale, `صورة ${i + 1}`, `Photo ${i + 1}`)}
              aria-current={i === at}
              className={cn("relative h-14 w-14 overflow-hidden bg-bk-surface-alt ring-[3px] transition-shadow duration-bk-base lg:h-20 lg:w-20", thumbClassName, i === at ? "ring-white" : "ring-white/0")}
            >
              <FillPhoto src={src} sizes="80px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
