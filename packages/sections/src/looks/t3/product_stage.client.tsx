"use client";

// The stage's photos: a swipe on a phone, with a small photo row to jump.
// A colour or size picked beside it brings its own photo forward.

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { ClipStage } from "../../helpers/clip-mark";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { useVariantStore } from "../../helpers/variant-store";
import type { Product } from "../../types";
import type { Scene } from "./product_stage";
import { FillPhoto, NameLetter, say } from "./shared";

/** The box around the photos: its edge, its shape, and the small photos'.
 *  In the sunny scene each photo is a print of its own and the next one
 *  looks in from the side. The words lie under the print, where the wall is
 *  light, so a product without a photo keeps an empty one. */
const FRAME: Record<Scene, { wrap: string; box: string; slide?: string; thumb: string; row?: string }> = {
  sky: { wrap: "", box: "aspect-[10/11] lg:aspect-[5/6] lg:rounded-3xl", thumb: "rounded-xl" },
  sunlit: {
    wrap: "pt-[4.75rem] lg:mx-auto lg:w-[min(100%,29rem)] lg:pt-0",
    box: "-mb-10 gap-[4vw] px-[11vw] pb-10 lg:-m-10 lg:gap-16 lg:p-10",
    slide: "aspect-[4/5] w-[78vw] rounded-[1.6rem] bg-[#f6e6cb] shadow-[0_1.8rem_2.6rem_-1.2rem_rgb(58_26_2/.6),0_.2rem_.7rem_rgb(58_26_2/.2)] lg:w-full lg:rounded-[2rem]",
    thumb: "rounded-xl",
    row: "justify-center",
  },
  counter: { wrap: "", box: "aspect-square lg:rounded-3xl", thumb: "rounded-xl" },
  patchwork: { wrap: "", box: "aspect-square", thumb: "" },
  toy_box: { wrap: "px-4 pt-2 lg:px-0 lg:pt-0", box: "aspect-square rounded-[2rem] lg:rounded-[2.5rem]", thumb: "rounded-2xl" },
};

/** From one photo to the next. */
const strideOf = (track: HTMLElement) => {
  const [a, b] = track.children;
  return a instanceof HTMLElement && b instanceof HTMLElement ? Math.abs(b.offsetLeft - a.offsetLeft) : track.clientWidth;
};

export function StageGallery({
  productId,
  name,
  photos,
  clip,
  variantPhotos,
  scene,
  locale,
}: {
  productId: string;
  name: string;
  photos: string[];
  /** Plays over the product's main photo, never over a colour's own. */
  clip: Product["clip"];
  variantPhotos: Record<string, string>;
  scene: Scene;
  locale: LocaleCode;
}) {
  const preview = useVariantStore((s) => s.preview[productId] ?? null);
  const chosen = useVariantStore((s) => s.selected[productId] ?? null);
  const lead = (chosen && variantPhotos[chosen]) || preview;
  const list = lead ? [lead, ...photos.filter((u) => u !== lead)] : photos;
  const [at, setAt] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const rtl = readsRtl(locale);
  const frame = FRAME[scene];

  useEffect(() => {
    if (lead) trackRef.current?.scrollTo({ left: 0, behavior: "smooth" });
  }, [lead]);

  const slides: (string | null)[] = list.length > 0 ? list : frame.slide ? [null] : [];
  if (slides.length === 0) return null;
  const go = (i: number) => {
    const el = trackRef.current;
    el?.scrollTo({ left: strideOf(el) * i * (rtl ? -1 : 1), behavior: "smooth" });
  };

  return (
    <div className={cn("relative", frame.wrap)}>
      <div
        ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setAt(Math.round(Math.abs(el.scrollLeft) / Math.max(1, strideOf(el))));
        }}
        className={cn("hide-scrollbar relative flex snap-x snap-mandatory overflow-x-auto", frame.box, rtl && "[direction:rtl]")}
      >
        {slides.map((src, i) => (
          <div key={src ?? "no-photo"} className={cn("relative shrink-0 snap-center overflow-hidden", frame.slide ?? "h-full w-full")}>
            {src === null ? (
              <NameLetter name={name} />
            ) : (
              <>
                <FillPhoto
                  src={src}
                  alt={i === 0 ? name : ""}
                  priority={i === 0}
                  sizes="(min-width:1024px) 700px, 100vw"
                />
                {src === photos[0] && <ClipStage product={{ clip }} locale={locale} />}
              </>
            )}
          </div>
        ))}
      </div>
      {list.length > 1 && (
        <div className={cn("relative flex gap-2 pt-3", rtl && "flex-row-reverse", scene === "toy_box" ? "px-1" : "px-5 lg:px-0", frame.row)}>
          {list.slice(0, 5).map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => go(i)}
              aria-label={say(locale, `صورة ${i + 1}`, `Photo ${i + 1}`)}
              aria-current={i === at}
              className={cn(
                "relative h-15 w-15 overflow-hidden bg-bk-surface-alt outline-2 outline-offset-2 transition-[outline-color] duration-bk-base lg:h-20 lg:w-20",
                frame.thumb,
                i === at ? "outline-bk-ink" : "outline-transparent",
              )}
            >
              <FillPhoto src={src} sizes="80px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
