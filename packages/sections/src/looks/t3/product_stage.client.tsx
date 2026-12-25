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
import { FillPhoto, say } from "./shared";

/** The box around the photos: its edge, its shape, and the small photos'. */
const FRAME: Record<Scene, { wrap: string; box: string; thumb: string }> = {
  sky: { wrap: "", box: "aspect-[10/11] lg:aspect-[5/6] lg:rounded-3xl", thumb: "rounded-xl" },
  museum: { wrap: "", box: "aspect-[7/8] lg:aspect-[3/4] [&_img]:object-[50%_70%]", thumb: "" },
  counter: { wrap: "", box: "aspect-square lg:rounded-3xl", thumb: "rounded-xl" },
  patchwork: { wrap: "", box: "aspect-square", thumb: "" },
  toy_box: { wrap: "px-4 pt-2 lg:px-0 lg:pt-0", box: "aspect-square rounded-[2rem] lg:rounded-[2.5rem]", thumb: "rounded-2xl" },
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

  if (list.length === 0) return null;
  const go = (i: number) => {
    const el = trackRef.current;
    el?.scrollTo({ left: el.clientWidth * i * (rtl ? -1 : 1), behavior: "smooth" });
  };

  return (
    <div className={cn("relative", frame.wrap)}>
      <div
        ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setAt(Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)));
        }}
        className={cn("hide-scrollbar relative flex snap-x snap-mandatory overflow-x-auto", frame.box, rtl && "[direction:rtl]")}
      >
        {list.map((src, i) => (
          <div key={src} className="relative h-full w-full shrink-0 snap-center">
            <FillPhoto
              src={src}
              alt={i === 0 ? name : ""}
              priority={i === 0}
              sizes="(min-width:1024px) 700px, 100vw"
            />
            {src === photos[0] && <ClipStage product={{ clip }} locale={locale} />}
          </div>
        ))}
      </div>
      {list.length > 1 && (
        <div className={cn("flex gap-2 pt-3", rtl && "flex-row-reverse", scene === "toy_box" ? "px-1" : "px-5 lg:px-0")}>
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
