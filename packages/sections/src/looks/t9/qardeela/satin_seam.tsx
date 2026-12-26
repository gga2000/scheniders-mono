// A satin ribbon round the photo, tied in a bow. It lies on the photo, just
// over the edge of the buying sheet, so the bow never reaches a long name.

import Image from "next/image";
import { cn } from "../../../helpers/utils";

const PHOTOS = "/example-products/looks/t9_qardeela";

export function SatinSeam({ rtl }: { rtl: boolean }) {
  return (
    <>
      <span className="absolute inset-x-0 -top-[4.1rem] h-9 shadow-[0_6px_14px_rgb(0_30_18/.5)] lg:hidden" style={{ background: `linear-gradient(rgb(255 255 255/.2),transparent 45%,rgb(0 30 18/.34)),url(${PHOTOS}/satin.webp) 0 50%/auto 100% repeat-x` }} />
      <span className={cn("absolute inset-y-0 hidden w-14 shadow-[0_0_22px_rgb(0_30_18/.45)] lg:block", rtl ? "left-8" : "right-8")} style={{ background: `linear-gradient(90deg,rgb(0 30 18/.3),transparent 40%,rgb(255 255 255/.16)),url(${PHOTOS}/satin-v.webp) 50% 0/100% auto repeat-y` }} />
      <Image
        src={`${PHOTOS}/bow.webp`}
        alt=""
        width={720}
        height={612}
        sizes="(min-width:1024px) 216px, 128px"
        className={cn(
          "absolute -top-[6rem] h-auto w-32 drop-shadow-[0_8px_8px_rgb(0_30_18/.45)] lg:top-[16%] lg:w-[13.5rem] lg:max-w-none",
          rtl ? "left-[8%] lg:left-[3.75rem] lg:-translate-x-1/2" : "right-[8%] lg:right-[3.75rem] lg:translate-x-1/2",
        )}
      />
    </>
  );
}
