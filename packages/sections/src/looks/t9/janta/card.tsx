// Janta's product card: the photo is a bag. A stitched leather handle stands
// up behind its top edge, in the room between two rows.

import Image from "next/image";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function JantaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <Image
          src="/example-products/looks/t9_janta/handle.webp"
          alt=""
          width={876}
          height={900}
          sizes="(min-width:1024px) 13vw, 100px"
          draggable={false}
          className="pointer-events-none absolute bottom-[calc(100%-26cqw)] left-1/2 h-auto w-[54cqw] -translate-x-1/2"
        />
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[4/5] overflow-hidden rounded-[1.4rem] bg-bk-surface-alt shadow-[0_10px_20px_rgb(110_64_0/.2)] lg:rounded-[2rem]">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 23vw, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className={cn("absolute bottom-3 z-[2] lg:bottom-4", rtl ? "left-3 lg:left-4" : "right-3 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("flex flex-col items-start px-1 pt-3.5 lg:pt-5", rtl ? "text-right [direction:rtl]" : "text-left")}>
        <span className="text-pretty text-[clamp(1.05rem,7cqw,1.5rem)] font-semibold leading-snug">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-0.5 font-bk-display text-[clamp(1.35rem,11.5cqw,2.3rem)] font-extrabold leading-[1.3]" />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function JantaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-4 lg:mb-8", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="text-balance font-bk-display text-[3.3rem] font-extrabold leading-[1.3] lg:text-[7rem]">{heading}</h2>
      {subheading && <p className="text-lg font-medium lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const jantaGrid: LookGrid = {
  Card: JantaCard,
  gridClassName:
    "grid grid-cols-2 gap-x-3.5 gap-y-20 pt-16 [&:not(:has(>:nth-child(2)))]:grid-cols-1 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-40 lg:pt-32 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto w-full max-w-[96rem]",
  Heading: JantaHeading,
};
