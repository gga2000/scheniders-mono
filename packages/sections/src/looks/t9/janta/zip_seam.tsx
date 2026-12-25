// The photo and the buying sheet are two sides of one bag: a closed zip runs
// where they meet, its slider resting at one end.

import Image from "next/image";
import { cn } from "../../../helpers/utils";

const PHOTOS = "/example-products/looks/t9_janta";

export function ZipSeam({ rtl }: { rtl: boolean }) {
  return (
    <>
      <span className="absolute inset-x-0 -top-10 h-10 shadow-[0_5px_12px_rgb(70_40_0/.4)] lg:hidden" style={{ background: `url(${PHOTOS}/zip-h.webp) 0 50%/auto 100% repeat-x` }} />
      <span className={cn("absolute inset-y-0 hidden w-16 shadow-[0_0_20px_rgb(70_40_0/.45)] lg:block", rtl ? "left-0" : "right-0")} style={{ background: `url(${PHOTOS}/zip-v.webp) 50% 0/100% auto repeat-y` }} />
      <Image
        src={`${PHOTOS}/zip-slider.webp`}
        alt=""
        width={89}
        height={460}
        sizes="60px"
        className={cn(
          "absolute h-auto w-[1.9rem] drop-shadow-[3px_4px_4px_rgb(50_28_0/.5)] max-lg:left-[5.2rem] max-lg:top-[-6.15rem] max-lg:-rotate-90 lg:top-[14%] lg:w-[3.6rem] lg:max-w-none",
          rtl ? "lg:left-8 lg:-translate-x-1/2" : "lg:right-8 lg:translate-x-1/2",
        )}
      />
    </>
  );
}
