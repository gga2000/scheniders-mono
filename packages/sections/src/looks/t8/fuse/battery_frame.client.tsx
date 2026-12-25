"use client";

// Fuse's product page: the photo is inside a battery, and the battery's
// cells are its photos, charged up to the one that shows.

import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { say } from "../../t3/shared";
import { Track, useGallery, type FrameProps } from "../gallery";

const CELLS = 8;

export function BatteryFrame(p: FrameProps) {
  const g = useGallery(p);
  const cells = g.list.slice(0, CELLS);
  return (
    <div className="px-3 pt-3 lg:sticky lg:top-0 lg:p-6 lg:pt-10">
      <div className="relative rounded-[2.3rem] bg-[#14100a] p-2 lg:flex lg:h-[min(calc(100svh-4.5rem),59rem)] lg:flex-col lg:rounded-[4rem] lg:p-3.5">
        <span aria-hidden="true" className="absolute inset-x-[34%] -top-3 h-3.5 rounded-t-[.7rem] bg-[#14100a] lg:-top-5 lg:h-6 lg:rounded-t-[1.2rem]" />
        <div className="relative aspect-[1/1.02] max-h-[max(76vw,calc(100svh-21rem))] w-full overflow-hidden rounded-[1.8rem] lg:aspect-auto lg:max-h-none lg:flex-1 lg:rounded-[3.2rem]">
          <Track gallery={g} p={p} sizes="(min-width:1024px) 53vw, 100vw" />
        </div>
        {cells.length > 1 && (
          <div className={cn("flex gap-1.5 px-1.5 lg:gap-2.5 lg:px-4", readsRtl(p.locale) && "[direction:rtl]")}>
            {cells.map((src, i) => (
              <button key={src} type="button" onClick={() => g.go(i)} aria-label={say(p.locale, `صورة ${i + 1}`, `Photo ${i + 1}`)} aria-current={i === g.at} className="flex h-12 flex-1 items-center lg:h-16">
                <span className={cn("h-5 w-full rounded-md transition-colors duration-bk-base lg:h-7 lg:rounded-lg", i <= g.at ? "bg-[#ffc814]" : "bg-[#4d4022]")} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
