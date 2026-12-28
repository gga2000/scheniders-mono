"use client";

// Shasha's product page: the photo is open in a window on the desktop, and
// the other photos wait in the strip under it, or beside it on a computer.

import { useEffect, useRef } from "react";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { Jump, placesOf, Track, useGallery, type FrameProps } from "../gallery";
import { Name } from "../name";

export function WindowFrame(p: FrameProps) {
  const g = useGallery(p);
  const rtl = readsRtl(p.locale);
  const strip = useRef<HTMLDivElement>(null);

  // A long strip follows the photo that shows; the page itself stays put.
  useEffect(() => {
    const el = strip.current;
    const small = el?.children[g.at]?.getBoundingClientRect();
    if (!el || !small || (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)) return;
    const box = el.getBoundingClientRect();
    el.scrollBy({ left: small.left + small.width / 2 - box.left - box.width / 2, top: small.top + small.height / 2 - box.top - box.height / 2, behavior: "smooth" });
  }, [g.at]);

  return (
    <div className="px-3 lg:p-0">
      <div className="flex w-full flex-col overflow-hidden rounded-[1.25rem] bg-[#f4f7ff] text-[#0b21b8] shadow-[0_24px_60px_-20px_rgb(2_8_60/.8)] lg:h-[var(--frame)] lg:rounded-[2rem]">
        <div className={cn("flex h-11 shrink-0 items-center gap-3 px-4 lg:h-16 lg:px-7", rtl && "flex-row-reverse")}>
          <span aria-hidden="true" className="flex gap-1.5 lg:gap-2.5">
            {[1, 0.55, 0.25].map((o) => (
              <span key={o} className="h-3 w-3 rounded-full bg-current lg:h-4 lg:w-4" style={{ opacity: o }} />
            ))}
          </span>
          <Name locale={p.locale} className="min-w-0 flex-1 text-sm font-bold lg:text-lg">{p.name}</Name>
          {g.list.length > 1 && (
            <span className="text-sm font-bold tabular-nums [direction:ltr] lg:text-lg">
              {g.at + 1} / {g.list.length}
            </span>
          )}
        </div>
        <div className={cn("lg:flex lg:min-h-0 lg:flex-1", !rtl && "lg:flex-row-reverse")}>
          <div className="relative aspect-[1/1.02] max-h-[max(60vw,calc(100svh-22rem))] w-full [@media(max-width:1023px)_and_(max-height:600px)]:max-h-[max(60vw,calc(100svh-18rem))] lg:aspect-auto lg:max-h-none lg:w-auto lg:flex-1">
            <Track gallery={g} p={p} sizes="(min-width:1024px) 53vw, 100vw" />
          </div>
          {g.list.length > 1 && (
            <div ref={strip} className={cn("hide-scrollbar flex shrink-0 gap-2 overflow-x-auto p-2.5 [@media(max-width:1023px)_and_(max-height:600px)]:hidden lg:flex-col lg:gap-3 lg:px-4 lg:pb-4 lg:pt-1", rtl && "[direction:rtl]")}>
              {placesOf(g, g.list.length).map((place) => (
                <Jump key={place.photo} gallery={g} place={place} locale={p.locale} className={cn("h-12 w-12 rounded-lg transition-shadow duration-bk-base lg:h-20 lg:w-20 lg:rounded-2xl", place.on && "shadow-[inset_0_0_0_3px_#0b21b8,0_0_0_2px_#0b21b8]")} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
