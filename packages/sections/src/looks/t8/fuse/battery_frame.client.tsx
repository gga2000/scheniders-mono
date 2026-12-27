"use client";

// Fuse's product page: the photo is inside a battery, and the battery's
// cells are its photos, charged up to the one that shows.

import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { namesPhoto, Track, useGallery, type FrameProps } from "../gallery";

/** With more photos than this the cells stand closer together. */
const MANY = 8;

export function BatteryFrame(p: FrameProps) {
  const g = useGallery(p);
  return (
    <div className="px-3 pt-3 lg:px-0 lg:pt-5">
      <div className="relative rounded-[2.3rem] bg-[#14100a] p-2 lg:flex lg:h-[calc(var(--frame)-1.25rem)] lg:flex-col lg:rounded-[4rem] lg:p-3.5">
        <span aria-hidden="true" className="absolute inset-x-[34%] -top-3 h-3.5 rounded-t-[.7rem] bg-[#14100a] lg:-top-5 lg:h-6 lg:rounded-t-[1.2rem]" />
        <div className="relative aspect-[1/1.02] max-h-[max(56vw,calc(100svh-21rem))] w-full overflow-hidden rounded-[1.8rem] lg:aspect-auto lg:max-h-none lg:flex-1 lg:rounded-[3.2rem]">
          <Track gallery={g} p={p} sizes="(min-width:1024px) 53vw, 100vw" />
        </div>
        {g.list.length > 1 && (
          <div className={cn("flex px-1.5 lg:px-4", g.list.length > MANY ? "gap-1 lg:gap-1.5" : "gap-1.5 lg:gap-2.5", readsRtl(p.locale) && "[direction:rtl]")}>
            {g.list.map((src, i) => (
              <button key={src} type="button" onClick={() => g.go(i)} {...namesPhoto(i, i === g.at, p.locale)} className="flex h-12 flex-1 items-center lg:h-16">
                <span className={cn("h-5 w-full rounded-md transition-colors duration-bk-base lg:h-7 lg:rounded-lg", i <= g.at ? "bg-[#ffc814]" : "bg-[#4d4022]")} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
