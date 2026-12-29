"use client";

// The wall itself: it follows the size (and the colour) the shopper picks.
// The wall is scaled once, for the biggest size the product comes in, so a
// picked size grows or shrinks against a door that stays where it is.

import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../../../types";
import { drawnSizes, shownSize, type SizedProduct } from "../../../helpers/fit-scale";
import { showroomString } from "../../../helpers/showroom-strings";
import { cn } from "../../../helpers/utils";
import { useVariantStore } from "../../../helpers/variant-store";
import { flow } from "../kit";
import { cm, Piece, TALL_FROM_CM } from "./piece";

const TEXT = {
  cm: { ar: "{n} سم", en: "{n} cm", ku: "{n} سم" },
  tile: { ar: "كل كاشية {n} سم", en: "Each tile is {n} cm", ku: "هەر کاشییەک {n} سم" },
  depth: { ar: "العمق {n} سم", en: "{n} cm deep", ku: "قووڵی {n} سم" },
  door: { ar: "باب غرفة", en: "A room door", ku: "دەرگای ژوور" },
} as const;
const say = (k: keyof typeof TEXT, l: LocaleCode, n: number | string = "") => (TEXT[k][l] ?? TEXT[k].ar).replace("{n}", String(n));

const DOOR = { width: 90, height: 200 };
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
  /** How many centimetres the wall shows from the ground up; a phone steps back
   *  further from a wide piece, so both of its labels stay on the screen. */
  const view = tall ? Math.max(DOOR.height + 18, highest + 34) : Math.max(highest * 1.55, widest * 0.95);
  const phoneView = Math.max(view, widest * 1.55);
  const tile = tall ? 20 : view > 45 ? 10 : 5;
  return (
    <section className={cn("mt-10 overflow-hidden text-bk-ink lg:mt-16", flow(locale))}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="mb-5 text-balance px-5 text-center font-bk-display text-[36px] font-bold leading-[1.4] text-bk-primary-text lg:mb-8 lg:text-[60px]">
          {heading}
        </h2>
      )}
      <div
        className="[--view:var(--phone-view)] [--wall:360px] lg:[--view:var(--wide-view)] lg:[--wall:min(600px,64svh)]"
        style={{
          ["--phone-view" as string]: Math.round(phoneView),
          ["--wide-view" as string]: Math.round(view),
          ["--cm" as string]: "calc(var(--wall) / var(--view))",
          ["--tile" as string]: cm(tile),
        }}
      >
        <div className={cn("en-wall relative flex h-[var(--wall)] items-end [direction:ltr]", tall ? "justify-end pr-[68px] lg:justify-center lg:pr-0" : "justify-center")}>
          {tall && (
            <div aria-hidden="true" className="absolute bottom-0 left-[-6%] lg:left-[16%]" style={{ width: cm(DOOR.width), height: cm(DOOR.height) }}>
              <span className="absolute inset-0 border-x-[7px] border-t-[7px] border-bk-primary bg-bk-surface lg:border-x-[12px] lg:border-t-[12px]" />
              <span className="absolute inset-x-[22%] bottom-[8%] top-[56%] rounded-[4px] shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--bk-ink)_18%,transparent)]" />
              <span className="absolute inset-x-[22%] bottom-[50%] top-[10%] rounded-[4px] shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--bk-ink)_18%,transparent)]" />
              <span className="absolute right-[11%] top-[52%] h-2.5 w-2.5 rounded-full bg-bk-primary lg:h-4 lg:w-4" />
              <span className="absolute inset-x-0 top-[27%] text-center font-bk-display text-[15px] font-bold leading-[1.5] text-bk-primary-text lg:text-[22px]">
                {say("door", locale)}
                <bdi className="block">{say("cm", locale, DOOR.height)}</bdi>
              </span>
            </div>
          )}
          <div data-piece-size={`${size.width_cm}x${size.height_cm}`} className={cn("en-stand relative shrink-0", GROW)} style={{ width: cm(size.width_cm), height: cm(size.height_cm) }}>
            <Piece src={src} width={size.width_cm} height={size.height_cm} sizes="(max-width:1024px) 70vw, 600px" className={cn("en-panel", GROW)} />
            <span aria-hidden="true" className="absolute inset-x-0 -top-6 h-2 border-x-[2.5px] border-t-[2.5px] border-bk-primary lg:-top-9 lg:h-3" />
            <bdi className={cn(LABEL, "absolute -top-6 left-1/2 -translate-x-1/2 -translate-y-1/2 lg:-top-9")}>{say("cm", locale, size.width_cm)}</bdi>
            <span aria-hidden="true" className="absolute inset-y-0 -right-6 w-2 border-y-[2.5px] border-r-[2.5px] border-bk-primary lg:-right-9 lg:w-3" />
            <bdi className={cn(LABEL, "absolute -right-6 top-1/2 -translate-y-1/2 translate-x-1/2 lg:-right-9")}>{say("cm", locale, size.height_cm)}</bdi>
          </div>
        </div>
        {tall ? (
          <div className="en-floor h-[44px] border-t-[3px] border-bk-primary" aria-hidden="true" />
        ) : (
          <div aria-hidden="true">
            <div className="h-3 bg-bk-primary lg:h-4" />
            <div className="grid h-[52px] grid-cols-2 lg:h-[72px] lg:grid-cols-4">
              <span className="en-door !bg-bk-surface" />
              <span className="en-door !bg-bk-surface" />
              <span className="en-door hidden !bg-bk-surface lg:block" />
              <span className="en-door hidden !bg-bk-surface lg:block" />
            </div>
          </div>
        )}
        <p className="flex flex-wrap justify-center gap-x-6 gap-y-1 px-5 py-4 font-bk-body text-[15px] font-medium lg:text-[18px]">
          {label && <span className="font-bold text-bk-primary-text">{showroomString("drawn_size", locale, { label })}</span>}
          {size.depth_cm !== null && <span>{say("depth", locale, size.depth_cm)}</span>}
          <span>{say("tile", locale, tile)}</span>
        </p>
      </div>
    </section>
  );
}
