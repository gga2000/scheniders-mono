// The paper tag this shop writes every price on: hole, string and all. It
// hangs upright from a piece that was dug out, and on its side from the foot
// of a photo, tied to the corner where the reading starts.

import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../../../types";
import { discountPercent, formatPercent, formatPriceParts } from "../../../helpers/format";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";

export const PHOTOS = "/example-products/looks/t7_lakta";
export const PAPER = { src: `${PHOTOS}/tag.webp`, pink: `${PHOTOS}/tag-pink.webp`, w: 350, h: 684 };

/** How large a price can stand on so much paper, by its number of letters:
 *  this face's figures are about half as wide as they are tall, the one
 *  Kurdish is set in has wider ones. Everything in shares of the paper. */
export const figures = (text: string, room: number, most: number, locale: LocaleCode) => `${Math.min(most, room / (text.length * (locale === "ku" ? 0.62 : 0.47))).toFixed(1)}cqw`;

/** The price of a card, its real old price struck out under it. Sizes are
 *  shares of the card's own width. */
export function PriceTag({ product, locale, className }: { product: Pick<Product, "price" | "compare_at_price">; locale: LocaleCode; className?: string }) {
  const rtl = readsRtl(locale);
  const now = formatPriceParts(product.price, locale);
  const off = discountPercent(product.price, product.compare_at_price);
  return (
    <span
      className={cn("price-tag block aspect-[420/215] w-[74cqw] bg-[length:100%_100%] text-center text-[#17351f] [direction:ltr]", rtl ? "pl-[2cqw] pr-[25cqw] [transform-origin:78%_50%]" : "pl-[25cqw] pr-[2cqw] [transform-origin:22%_50%]", className)}
      style={{ backgroundImage: `url(${PHOTOS}/${rtl ? "tag-right" : "tag-left"}.webp)` }}
    >
      <span className="flex h-full flex-col items-center justify-center">
        <bdi className="font-bk-display font-normal leading-[1.05] tabular-nums" style={{ fontSize: figures(now.amount, 45, 17.5, locale) }}>{now.amount}</bdi>
        <span className={cn("flex items-baseline gap-[2cqw] text-[6.6cqw] font-semibold leading-tight", rtl && "flex-row-reverse")}>
          {off !== null && <s className="font-normal opacity-70"><bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi></s>}
          <span className="opacity-75">{now.currency}</span>
          {off !== null && <span className="text-[#c01058]">−{formatPercent(off, locale)}</span>}
        </span>
      </span>
    </span>
  );
}
