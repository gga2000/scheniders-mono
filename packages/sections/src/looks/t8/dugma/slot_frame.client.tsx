"use client";

// Dugma's product page: the photo stands in a lit compartment behind the
// steel spring, the price is on the machine's small screen, and its round
// buttons are the photos. They stand under the glass on a phone and beside
// it on a computer, as on a real machine.

import { cn } from "../../../helpers/utils";
import { FillPhoto } from "../../t3/shared";
import { namesPhoto, placesOf, Track, useGallery, type FrameProps } from "../gallery";
import { Led } from "./led";

/** Past this many there is no room left for the price. */
const KEYS = 4;

const METAL = "bg-[linear-gradient(102deg,#0c7d58,#05603f_20%,#0b7150_44%,#04583a_70%,#0d7f5a)] shadow-[inset_0_1px_0_rgb(255_255_255/.45),inset_0_-3px_6px_rgb(0_30_20/.5),0_1.4rem_2.6rem_-.8rem_rgb(0_25_16/.8)]";

export function SlotFrame(p: FrameProps) {
  const g = useGallery(p);
  const keys = placesOf(g, KEYS);
  const panel = keys.length > 1;
  return (
    <div className="px-3 pt-1 lg:p-0">
      <div className={cn("relative rounded-[1.4rem] p-2.5 [direction:ltr] lg:flex lg:h-[var(--frame)] lg:gap-5 lg:rounded-[2.2rem] lg:p-5", !panel && "lg:flex-col", METAL)}>
        <div className="relative aspect-[1/1.02] max-h-[max(52vw,calc(100svh-22rem))] w-full overflow-hidden rounded-[.8rem] shadow-[0_0_0_3px_#02140d] lg:aspect-auto lg:max-h-none lg:w-auto lg:flex-1 lg:rounded-[1.2rem] lg:shadow-[0_0_0_5px_#02140d]">
          <Track gallery={g} p={p} sizes="(min-width:1024px) 53vw, 100vw" />
          <span aria-hidden="true" className="dug-light" />
          <span aria-hidden="true" className="dug-coil !bottom-0" />
        </div>
        <div className={cn("flex items-center gap-2 pt-2.5 lg:pt-0", panel && "lg:w-44 lg:flex-wrap lg:content-start lg:justify-center lg:gap-4 lg:pb-[4.75rem]")}>
          <span aria-hidden="true" className="grid h-14 min-w-0 flex-1 place-items-center overflow-hidden rounded-[.7rem] bg-[#040706] text-[2.3rem] leading-none shadow-[inset_0_2px_6px_#000,0_1px_0_rgb(255_255_255/.25)] [container-type:inline-size] lg:h-24 lg:basis-full lg:rounded-[1rem] lg:text-[3.2rem]">
            <Led style={{ fontSize: `min(1em,${(178 / p.price.length).toFixed(1)}cqw)` }}>{p.price}</Led>
          </span>
          {panel &&
            keys.map((key, i) => (
              <button
                key={i}
                type="button"
                onClick={key.press}
                {...namesPhoto(key.photo, key.on, p.locale)}
                className="relative h-14 w-14 shrink-0 text-lg font-bold tabular-nums transition-transform duration-100 active:scale-95 lg:h-20 lg:w-20 lg:text-2xl"
              >
                <FillPhoto src="/example-products/looks/t8_dugma/key.webp" sizes="80px" />
                <span className={cn("absolute -inset-[23%] transition-opacity duration-bk-base", !key.on && "opacity-0")}>
                  <FillPhoto src="/example-products/looks/t8_dugma/key-lit.webp" sizes="120px" />
                </span>
                {/* «4+»: the fourth, and there are more behind it. */}
                <span className={cn("absolute inset-0 grid place-items-center", key.on ? "text-[#00513a]" : "text-[#f6fffb]")}>
                  {`${key.photo + 1}${key.more > 0 ? "+" : ""}`}
                </span>
              </button>
            ))}
          {/* Where the change comes out. */}
          {panel && <span aria-hidden="true" className="absolute bottom-5 right-5 hidden h-14 w-44 rounded-[.8rem] bg-[linear-gradient(#010805,#043526)] shadow-[inset_0_3px_8px_#000,0_1px_0_rgb(255_255_255/.35)] lg:block" />}
        </div>
      </div>
    </div>
  );
}
