"use client";

// The kitchen itself: it follows the size (and the colour) the shopper picks.
// It is scaled once, for the biggest size the product comes in, so a picked
// size grows or shrinks against cupboards that stay where they are.

import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../../../types";
import { drawnSizes, shownSize, type SizedProduct } from "../../../helpers/fit-scale";
import { showroomString } from "../../../helpers/showroom-strings";
import { cn } from "../../../helpers/utils";
import { useVariantStore } from "../../../helpers/variant-store";
import { flow } from "../kit";
import { Piece } from "./piece";
import { cm, CUPBOARD_CM, DOOR_CM, TALL_FROM_CM, WORKTOP_CM } from "./room";

const TEXT = {
  cm: { ar: "{n} سم", en: "{n} cm", ku: "{n} سم" },
  tile: { ar: "كل كاشية {n} سم", en: "Each tile is {n} cm", ku: "هەر کاشییەک {n} سم" },
  depth: { ar: "العمق {n} سم", en: "{n} cm deep", ku: "قووڵی {n} سم" },
  counter: { ar: "كاونتر المطبخ", en: "Kitchen counter", ku: "کاونتەری چێشتخانە" },
} as const;
const say = (k: keyof typeof TEXT, l: LocaleCode, n: number | string = "") => (TEXT[k][l] ?? TEXT[k].ar).replace("{n}", String(n));

/** What shows of the cupboards under a piece that stands on them, in centimetres. */
const FRONT_CM = 26;
const LABEL = "whitespace-nowrap rounded-full bg-bk-primary px-3 font-bk-display text-[17px] font-bold leading-[1.75] text-bk-on-primary lg:px-4 lg:text-[24px]";
/** The piece and its two measures change size together. */
const GROW = "transition-[width,height] duration-500 ease-out motion-reduce:transition-none";

export type SizedPiece = SizedProduct & Pick<Product, "id" | "image_url">;

export function ProductSizeWall({ piece, heading, locale }: { piece: SizedPiece; heading: string; locale: LocaleCode }) {
  const picks = useVariantStore((s) => s.picks[piece.id]);
  const colour = useVariantStore((s) => s.preview[piece.id]);
  const shown = shownSize(piece, picks);
  const src = colour ?? piece.image_url;
  if (!shown || !src) return null;
  const { size, label } = shown;
  const sizes = drawnSizes(piece);
  const widest = Math.max(...sizes.map((s) => s.width_cm));
  const highest = Math.max(...sizes.map((s) => s.height_cm));
  const tall = highest >= TALL_FROM_CM;
  /** How many centimetres of wall show from where the piece stands. A small
   *  piece keeps enough of the kitchen round it to be measured by. */
  const view = tall ? highest + 30 : Math.max(highest * 1.4, widest * 0.95, 62);
  /** What must fit across a phone: the piece, and beside a tall one the
   *  cupboard door that says how high the counter is. */
  const across = tall ? widest + DOOR_CM - 6 : widest;
  return (
    <section id="real-size" data-stands={tall ? "floor" : "counter"} className={cn("mt-10 scroll-mt-[100px] overflow-hidden text-bk-ink lg:mt-16 lg:scroll-mt-[136px]", flow(locale))}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="mb-5 text-balance px-5 text-center font-bk-display text-[36px] font-bold leading-[1.4] text-bk-primary-text lg:mb-8 lg:text-[60px]">
          {heading}
        </h2>
      )}
      {/* As large as the wall is high, and never wider than the screen with both measures beside it. */}
      <div
        className={cn(
          "[--cm:min(calc(360px/var(--view)),calc((100vw-var(--beside))/var(--across)))] lg:[--cm:min(calc(min(600px,64svh)/var(--view)),calc((100vw-264px)/var(--widest)))]",
          tall ? "[--beside:98px]" : "[--beside:166px]",
        )}
        style={{ ["--view" as string]: Math.round(view), ["--across" as string]: across, ["--widest" as string]: widest }}
      >
        <div
          className={cn("en-tiles relative flex items-end [--floor:0px] [direction:ltr]", tall ? "justify-end pr-[92px] [--sun:10%] lg:justify-center lg:pr-0 lg:[--sun:80%]" : "justify-center")}
          style={tall ? { height: "calc(var(--view) * var(--cm))" } : { height: `calc((var(--view) + ${FRONT_CM}) * var(--cm))`, paddingBottom: cm(FRONT_CM - (CUPBOARD_CM - WORKTOP_CM)), ["--sill" as string]: FRONT_CM + 7 }}
        >
          {!tall && <span aria-hidden="true" className="en-run left-1/2 -translate-x-1/2" style={{ bottom: cm(FRONT_CM - CUPBOARD_CM) }} />}
          <div data-piece-size={`${size.width_cm}x${size.height_cm}`} className={cn("en-stand relative z-[1] shrink-0", GROW)} style={{ width: cm(size.width_cm), height: cm(size.height_cm) }}>
            {tall && (
              <>
                <span aria-hidden="true" className="en-run" style={{ right: `calc(100% + ${cm(4)})` }} />
                <span aria-hidden="true" className="absolute grid place-items-center px-2 text-center font-bk-body text-[12px] font-semibold leading-[1.6] text-[#2b130d] lg:text-[17px]" style={{ right: `calc(100% + ${cm(8)})`, bottom: cm(20), width: `min(${cm(DOOR_CM)}, calc(100vw - 92px - ${cm(size.width_cm + 8)}))`, height: cm(54) }}>
                  <span>
                    {say("counter", locale)}
                    <bdi className="block font-bk-display text-[17px] font-bold leading-[1.5] lg:text-[26px]">{say("cm", locale, CUPBOARD_CM)}</bdi>
                  </span>
                </span>
              </>
            )}
            <Piece src={src} width={size.width_cm} height={size.height_cm} sizes="(max-width:1024px) 70vw, 600px" className={GROW} />
            <span aria-hidden="true" className="absolute inset-x-0 -top-6 h-2 border-x-[2.5px] border-t-[2.5px] border-[#2b130d] lg:-top-9 lg:h-3" />
            <bdi className={cn(LABEL, "absolute -top-6 left-1/2 -translate-x-1/2 -translate-y-1/2 lg:-top-9")}>{say("cm", locale, size.width_cm)}</bdi>
            <span aria-hidden="true" className="absolute inset-y-0 -right-[46px] w-2 border-y-[2.5px] border-r-[2.5px] border-[#2b130d] lg:-right-[72px] lg:w-3" />
            <bdi className={cn(LABEL, "absolute -right-[46px] top-1/2 -translate-y-1/2 translate-x-1/2 lg:-right-[72px]")}>{say("cm", locale, size.height_cm)}</bdi>
          </div>
        </div>
        {tall && <div className="en-ground" aria-hidden="true" />}
        <p className="flex flex-wrap justify-center gap-x-6 gap-y-1 px-5 py-4 font-bk-body text-[15px] font-medium lg:text-[18px]">
          {label && <span className="font-bold text-bk-primary-text">{showroomString("drawn_size", locale, { label })}</span>}
          {size.depth_cm !== null && <span>{say("depth", locale, size.depth_cm)}</span>}
          <span>{say("tile", locale, 10)}</span>
        </p>
      </div>
    </section>
  );
}
