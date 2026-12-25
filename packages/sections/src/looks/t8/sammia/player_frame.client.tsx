"use client";

// Sammia's product page: the photo is the song that is on, and the line
// under it runs through the photos as a player's runs through a song.

import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { say } from "../../t3/shared";
import { Track, useGallery, type FrameProps } from "../gallery";

/** Past this many, the line has no room for a finger on each. */
const STOPS = 8;

export function PlayerFrame(p: FrameProps) {
  const g = useGallery(p);
  const rtl = readsRtl(p.locale);
  const stops = g.list.slice(0, STOPS);
  return (
    <div className="px-3 lg:sticky lg:top-0 lg:flex lg:h-[min(100svh,63rem)] lg:flex-col lg:p-6">
      <div className="relative aspect-[1/1.04] max-h-[max(78vw,calc(100svh-19.5rem))] w-full overflow-hidden rounded-[1.8rem] shadow-[0_26px_60px_-24px_rgb(50_0_0/.9)] lg:aspect-auto lg:max-h-none lg:flex-1 lg:rounded-[3rem]">
        <Track gallery={g} p={p} sizes="(min-width:1024px) 53vw, 100vw" />
      </div>
      {stops.length > 1 && (
        <div className={cn("flex items-center gap-3 px-2 font-bold tabular-nums lg:px-6 lg:pt-3 lg:text-xl", rtl && "[direction:rtl]")}>
          <span>{g.at + 1}</span>
          <div className="relative flex flex-1">
            <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-black/30" />
            <span aria-hidden="true" className="absolute start-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[#fff4ef] transition-[width] duration-bk-base" style={{ width: `${((g.at + 0.5) / stops.length) * 100}%` }} />
            <span aria-hidden="true" className="absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-[#fff4ef] shadow-[0_2px_10px_rgb(50_0_0/.5)] transition-[inset] duration-bk-base" style={{ insetInlineStart: `calc(${((g.at + 0.5) / stops.length) * 100}% - .625rem)` }} />
            {stops.map((src, i) => (
              <button key={src} type="button" onClick={() => g.go(i)} aria-label={say(p.locale, `صورة ${i + 1}`, `Photo ${i + 1}`)} aria-current={i === g.at} className="relative h-12 flex-1 lg:h-14" />
            ))}
          </div>
          <span className="opacity-80">{g.list.length}</span>
        </div>
      )}
    </div>
  );
}
