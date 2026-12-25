// Sandana's product card: a piece of one long wall. The photos stand edge
// to edge, so in a row the plants share one ledge, and the name and price
// are on the wall right under it.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function SandanaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  // Sizes follow the card's own width (cqw): it is large alone in a row on a
  // phone and on a computer, small in a pair.
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[4/5] overflow-hidden bg-[#d8447a]">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 25vw, 100vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        {/* It hangs over the photo's edge by less than the room above the
            name, so the counter it turns into never lies on the name. */}
        <div className={cn("absolute bottom-0 z-[2] translate-y-[35%] rounded-full shadow-[0_6px_14px_rgb(90_4_40/.4)] [--bk-on-primary:#43081f] [--bk-primary:#fff4ea]", rtl ? "left-[clamp(.75rem,5cqw,1.25rem)]" : "right-[clamp(.75rem,5cqw,1.25rem)]")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink
        href={productHref(product)}
        className={cn("flex flex-1 flex-col px-[clamp(.75rem,5cqw,1.25rem)] pb-[clamp(2rem,11cqw,2.75rem)] pt-[clamp(1rem,5cqw,1.25rem)]", rtl ? "items-start pl-16 text-right [direction:rtl]" : "items-start pr-16 text-left")}
      >
        <span className="text-[clamp(1.05rem,6.2cqw,1.5rem)] font-semibold leading-snug text-pretty">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-0.5 font-bk-display text-[clamp(1.45rem,8.6cqw,2.1rem)] font-bold leading-tight" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function SandanaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-8 px-5 lg:mb-14 lg:px-16", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.2rem] font-bold leading-[1.15] lg:text-[6rem]">{heading}</h2>
      {subheading && <p className="mt-2 text-lg lg:mt-4 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const sandanaGrid: LookGrid = {
  Card: SandanaCard,
  // On a phone one large plant, then two pairs, and so on; a last one that
  // would stand alone takes the whole width. A shop of three or less gets
  // larger ones on a computer too.
  gridClassName:
    "grid grid-cols-2 gap-0 max-lg:[&>:nth-child(5n+1)]:col-span-2 max-lg:[&>:last-child:nth-child(5n+2)]:col-span-2 max-lg:[&>:last-child:nth-child(5n+4)]:col-span-2 lg:grid-cols-4 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "w-full",
  Heading: SandanaHeading,
};
