// Hawa's product card: a wide photo, since bikes are wide, on the asphalt,
// with the price leaning the way the bike goes.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";
import { LEAN } from "./street";

function HawaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  // Sizes follow the card's own width (cqw): large alone in a row, small in
  // a pair.
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[4/3] overflow-hidden bg-[#2a2f1c]">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 50vw, 100vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className={cn("absolute bottom-[clamp(.5rem,4cqw,1.25rem)] z-[2] [--bk-on-primary:#dbe93a] [--bk-primary:#11140a]", rtl ? "left-[clamp(.5rem,4cqw,1.25rem)]" : "right-[clamp(.5rem,4cqw,1.25rem)]")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink
        href={productHref(product)}
        className={cn("flex flex-1 flex-col items-start px-[clamp(.75rem,5cqw,1.75rem)] pb-[clamp(1.6rem,8cqw,2.75rem)] pt-[clamp(.7rem,4cqw,1.25rem)]", rtl ? "text-right [direction:rtl]" : "text-left")}
      >
        <span className="text-[clamp(1rem,5.4cqw,1.5rem)] font-bold leading-snug text-pretty">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className={cn("font-bk-display text-[clamp(1.4rem,9.6cqw,3rem)] font-black leading-tight text-[#dbe93a]", LEAN, rtl ? "origin-right" : "origin-left")} showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function HawaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  const rtl = readsRtl(locale);
  return (
    <div className={cn("mb-8 px-5 lg:mb-14 lg:px-16", rtl ? "text-right" : "text-left")}>
      <h2 className={cn("font-bk-display text-[2.9rem] font-black leading-[1.35] text-[#dbe93a] lg:text-[6rem] lg:leading-[1.45]", LEAN, rtl ? "origin-top-right" : "origin-bottom-left")}>{heading}</h2>
      {subheading && <p className="mt-1 text-lg lg:mt-4 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const hawaGrid: LookGrid = {
  Card: HawaCard,
  // One large, then a pair, and so on (two large, then three on a
  // computer); a last one that would stand alone takes the whole width.
  gridClassName:
    "grid grid-cols-2 gap-0 max-lg:[&>:nth-child(3n+1)]:col-span-2 max-lg:[&>:last-child:nth-child(3n+2)]:col-span-2 lg:grid-cols-6 lg:[&>*]:col-span-2 lg:[&>:nth-child(5n+1)]:col-span-3 lg:[&>:nth-child(5n+2)]:col-span-3",
  boxClassName: "w-full",
  Heading: HawaHeading,
};
