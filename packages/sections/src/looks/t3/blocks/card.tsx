// Blocks' product card: the toy on its own colour, a bold name, and a
// yellow button that is easy to hit.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, PHOTO_EDGE, ProductPhoto, productHref } from "../shared";

function BlocksCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  return (
    <article className={cn("flex flex-col [--bk-on-primary:#14204a] [--bk-primary:#ffcf24]", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <StoreLink href={productHref(product)} aria-label={product.name} className={cn("group relative block aspect-square overflow-hidden rounded-[1.6rem] bg-bk-surface-alt lg:rounded-[2.25rem]", PHOTO_EDGE)}>
        <ProductPhoto
          product={product}
          priority={priority}
          sizes="(min-width:1024px) 300px, 50vw"
          className="transition-transform duration-500 ease-out group-hover:scale-[1.05] group-active:scale-[1.03] motion-reduce:transition-none"
        />
        <CardClip product={product} locale={locale} />
      </StoreLink>
      <div className="mt-3 flex flex-1 items-start justify-between gap-2 px-1">
        <StoreLink href={productHref(product)} className="min-w-0 flex-1">
          <span className="block text-[1.1rem] font-bold leading-snug text-balance lg:text-[1.35rem]">{cardName(product)}</span>
          <LookPrice product={product} locale={locale} className="mt-0.5 font-medium lg:text-lg" />
          <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
        </StoreLink>
        <CardBuy product={product} locale={locale} />
      </div>
    </article>
  );
}

function BlocksHeading({ heading, subheading }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className="mb-7 pt-6 text-center lg:mb-12 lg:pt-12">
      <h2 className="font-bk-display text-[2.3rem] font-extrabold leading-tight tracking-[-0.01em] lg:text-[4rem]">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft lg:text-lg">{subheading}</p>}
    </div>
  );
}

export const blocksGrid: LookGrid = {
  Card: BlocksCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-4 md:gap-x-6 md:gap-y-12",
  boxClassName: "mx-auto max-w-[80rem]",
  Heading: BlocksHeading,
};
