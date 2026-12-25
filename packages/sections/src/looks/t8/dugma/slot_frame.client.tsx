"use client";

// Dugma's product page: the photo stands in a lit compartment behind the
// steel spring, the price is on the small screen under it, and the machine's
// round buttons are its photos.

import { cn } from "../../../helpers/utils";
import { FillPhoto, say } from "../../t3/shared";
import { Track, useGallery, type FrameProps } from "../gallery";
import { Led } from "./led";

/** Past this many there is no room left for the price. */
const KEYS = 4;

const METAL = "bg-[linear-gradient(102deg,#0c7d58,#05603f_20%,#0b7150_44%,#04583a_70%,#0d7f5a)] shadow-[inset_0_1px_0_rgb(255_255_255/.45),inset_0_-3px_6px_rgb(0_30_20/.5),0_1.4rem_2.6rem_-.8rem_rgb(0_25_16/.8)]";

export function SlotFrame(p: FrameProps) {
  const g = useGallery(p);
  const keys = g.list.slice(0, KEYS);
  return (
    <div className="px-3 pt-1 lg:sticky lg:top-0 lg:p-6">
      <div className={cn("relative rounded-[1.4rem] p-2.5 lg:flex lg:h-[min(calc(100svh-3rem),60rem)] lg:flex-col lg:rounded-[2.2rem] lg:p-5", METAL)}>
        <div className="relative aspect-[1/1.02] max-h-[max(58vw,calc(100svh-22rem))] w-full overflow-hidden rounded-[.8rem] shadow-[0_0_0_3px_#02140d] lg:aspect-auto lg:max-h-none lg:flex-1 lg:rounded-[1.2rem] lg:shadow-[0_0_0_5px_#02140d]">
          <Track gallery={g} p={p} sizes="(min-width:1024px) 53vw, 100vw" />
          <span aria-hidden="true" className="dug-light" />
          <span aria-hidden="true" className="dug-coil !bottom-0" />
        </div>
        <div className="flex items-center gap-2 pt-2.5 [direction:ltr] lg:gap-3 lg:pt-5">
          <span aria-hidden="true" className="grid h-14 min-w-0 flex-1 place-items-center overflow-hidden rounded-[.7rem] bg-[#040706] text-[2.3rem] leading-none shadow-[inset_0_2px_6px_#000,0_1px_0_rgb(255_255_255/.25)] lg:h-20 lg:rounded-[1rem] lg:text-[3.4rem]">
            <Led>{p.price}</Led>
          </span>
          {keys.length > 1 &&
            keys.map((src, i) => (
              <button
                key={src}
                type="button"
                onClick={() => g.go(i)}
                aria-label={say(p.locale, `صورة ${i + 1}`, `Photo ${i + 1}`)}
                aria-current={i === g.at}
                className="relative h-14 w-14 shrink-0 text-lg font-bold tabular-nums transition-transform duration-100 active:scale-95 lg:h-20 lg:w-20 lg:text-2xl"
              >
                <FillPhoto src="/example-products/looks/t8_dugma/key.webp" sizes="80px" />
                <span className={cn("absolute -inset-[23%] transition-opacity duration-bk-base", i !== g.at && "opacity-0")}>
                  <FillPhoto src="/example-products/looks/t8_dugma/key-lit.webp" sizes="120px" />
                </span>
                <span className={cn("absolute inset-0 grid place-items-center", i === g.at ? "text-[#00513a]" : "text-[#f6fffb]")}>{i + 1}</span>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}
