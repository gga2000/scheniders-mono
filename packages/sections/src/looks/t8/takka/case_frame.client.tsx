"use client";

// Takka's product page: the photo is the back of a phone, and the lenses in
// its camera are the other photos.

import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { Jump, placesOf, Track, useGallery, type FrameProps } from "../gallery";

/** What a camera has room for. */
const LENSES = 4;

export function CaseFrame(p: FrameProps) {
  const g = useGallery(p);
  const lenses = placesOf(g, LENSES);
  return (
    <div className="px-3 lg:p-0">
      <div className="relative aspect-[4/4.7] max-h-[max(70vw,calc(100svh-17.5rem))] w-full overflow-hidden rounded-[2.9rem] lg:aspect-auto lg:h-[var(--frame)] lg:max-h-none lg:rounded-[4.5rem]">
        <Track gallery={g} p={p} sizes="(min-width:1024px) 53vw, 100vw" />
        {lenses.length > 1 && (
          <div className={cn("absolute top-5 flex flex-col items-center gap-1.5 rounded-full bg-[#160c12] p-1.5 pb-3.5 shadow-[0_4px_18px_rgb(30_0_15/.4)] lg:top-10 lg:gap-3 lg:p-3 lg:pb-7", readsRtl(p.locale) ? "right-5 lg:right-10" : "left-5 lg:left-10")}>
            {lenses.map((lens, i) => (
              <Jump
                key={i}
                gallery={g}
                place={lens}
                locale={p.locale}
                className={cn("h-11 w-11 rounded-full border-2 transition-[border-color] duration-bk-base lg:h-[calc(var(--frame)*.09)] lg:w-[calc(var(--frame)*.09)] lg:border-4", lens.on ? "border-[#ff9dc0]" : "border-[#3a2733]")}
              >
                {/* The glass over a lens. */}
                <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_24%,rgb(255_255_255/.55),rgb(255_255_255/0)_30%),radial-gradient(circle,rgb(0_0_0/0)_58%,rgb(0_0_0/.5))]" />
                {lens.more > 0 && <span aria-hidden="true" className="absolute inset-0 grid place-items-center rounded-full bg-[#160c12]/60 text-sm font-bold tabular-nums text-[#ff9dc0] [direction:ltr] lg:text-xl">+{lens.more}</span>}
              </Jump>
            ))}
            {/* …and its flash. */}
            <span aria-hidden="true" className="mt-0.5 h-2.5 w-2.5 rounded-full bg-[#fff1c9] shadow-[0_0_10px_#fff1c9aa] lg:h-4 lg:w-4" />
          </div>
        )}
      </div>
    </div>
  );
}
