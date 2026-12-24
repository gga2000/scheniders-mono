"use client";

// The stage's photos: a swipe on a phone, with a small photo row to jump.
// A colour or size picked beside it brings its own photo forward.

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { useVariantStore } from "../../helpers/variant-store";
import type { Scene } from "./product_stage";
import { FillPhoto, say } from "./shared";

const FRAME: Record<Scene, { wrap: string; box: string; photo?: string }> = {
  sky: { wrap: "", box: "aspect-[4/5] lg:aspect-[5/6] lg:rounded-bk-card" },
  museum: { wrap: "", box: "aspect-[4/5] lg:aspect-[5/6]" },
  shelf_edge: { wrap: "bg-[#e3f1ea] lg:rounded-bk-card", box: "aspect-square", photo: "mix-blend-multiply" },
  patchwork: { wrap: "", box: "aspect-square" },
  toy_box: { wrap: "px-4 pt-3 lg:px-0", box: "aspect-square rounded-[2rem] shadow-[0_12px_0_#0f1e4a]" },
};

export function StageGallery({
  productId,
  name,
  photos,
  variantPhotos,
  scene,
  locale,
}: {
  productId: string;
  name: string;
  photos: string[];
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
              className={frame.photo}
            />
          </div>
        ))}
      </div>
      {scene === "shelf_edge" && <span aria-hidden="true" className="block h-5 border-t-2 border-[#f7faf8] bg-bk-primary" />}
      {scene === "patchwork" && <span aria-hidden="true" className="pointer-events-none absolute inset-2.5 border-2 border-dashed border-[#fffaf0]/80" />}
      {list.length > 1 && (
        <div
          className={cn(
            "flex gap-2",
            rtl && "flex-row-reverse",
            scene === "toy_box" ? "mt-7 px-1" : scene === "shelf_edge" ? "absolute bottom-8 px-4" : "absolute px-4",
            scene === "museum" ? "top-4" : scene === "sky" ? "bottom-4" : scene === "patchwork" ? "bottom-5 px-6" : "",
            scene !== "toy_box" && (rtl ? "right-0" : "left-0"),
          )}
        >
          {list.slice(0, 5).map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => go(i)}
              aria-label={say(locale, `صورة ${i + 1}`, `Photo ${i + 1}`)}
              aria-current={i === at}
              className={cn(
                "relative h-14 w-14 overflow-hidden bg-bk-surface-alt outline-2 -outline-offset-2 transition-[outline-color] duration-bk-base",
                scene === "toy_box" ? "rounded-xl" : scene === "sky" ? "rounded-lg" : "",
                i === at ? "outline-current" : "outline-transparent",
              )}
            >
              <FillPhoto src={src} sizes="56px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
