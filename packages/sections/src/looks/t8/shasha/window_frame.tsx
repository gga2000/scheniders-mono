"use client";

// Shasha's product page: the photo is open in a window on the desktop, and
// the other photos wait in the strip under it.

import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { Jump, Track, useGallery, type FrameProps } from "../gallery";

const STRIP = 6;

export function WindowFrame(p: FrameProps) {
  const g = useGallery(p);
  const rtl = readsRtl(p.locale);
  return (
    <div className="px-3 lg:sticky lg:top-0 lg:p-6">
      <div className="flex w-full flex-col overflow-hidden rounded-[1.25rem] bg-[#f4f7ff] text-[#0b21b8] shadow-[0_24px_60px_-20px_rgb(2_8_60/.8)] lg:h-[min(calc(100svh-3rem),60rem)] lg:rounded-[2rem]">
        <div className={cn("flex h-11 shrink-0 items-center gap-3 px-4 lg:h-16 lg:px-7", rtl && "flex-row-reverse")}>
          <span aria-hidden="true" className="flex gap-1.5 lg:gap-2.5">
            {[1, 0.55, 0.25].map((o) => (
              <span key={o} className="h-3 w-3 rounded-full bg-current lg:h-4 lg:w-4" style={{ opacity: o }} />
            ))}
          </span>
          <span dir="auto" className={cn("min-w-0 flex-1 truncate text-sm font-bold lg:text-lg", rtl ? "text-right" : "text-left")}>{p.name}</span>
          {g.list.length > 1 && (
            <span className="text-sm font-bold tabular-nums [direction:ltr] lg:text-lg">
              {g.at + 1} / {g.list.length}
            </span>
          )}
        </div>
        <div className="relative aspect-[1/1.02] max-h-[max(74vw,calc(100svh-22rem))] w-full lg:aspect-auto lg:max-h-none lg:flex-1">
          <Track gallery={g} p={p} sizes="(min-width:1024px) 53vw, 100vw" />
        </div>
        {g.list.length > 1 && (
          <div className={cn("hide-scrollbar flex shrink-0 gap-2 overflow-x-auto p-2.5 lg:gap-3 lg:p-4", rtl && "[direction:rtl]")}>
            {g.list.slice(0, STRIP).map((src, i) => (
              <Jump key={src} gallery={g} i={i} locale={p.locale} className={cn("h-12 w-12 rounded-lg transition-shadow duration-bk-base lg:h-20 lg:w-20 lg:rounded-2xl", i === g.at && "shadow-[inset_0_0_0_3px_#0b21b8,0_0_0_2px_#0b21b8]")} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
