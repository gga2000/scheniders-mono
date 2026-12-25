// Nafnuf's product card: the photo hangs like a skirt, its foot cut to a
// hem that sways as it comes past. Name and price under it, nothing else.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function NafnufCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group block">
          <div className="hem-photo relative aspect-[3/4.15] overflow-hidden bg-bk-surface-alt">
            <ProductPhoto
              product={product}
              priority={priority}
              sizes="(min-width:1024px) 25vw, 50vw"
              className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
            />
            <CardClip product={product} locale={locale} />
          </div>
        </StoreLink>
        <div className={cn("absolute bottom-0 z-[2] translate-y-[30%] rounded-full", rtl ? "left-2 lg:left-4" : "right-2 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("flex flex-1 flex-col pt-3 lg:pt-5", rtl ? "items-start pl-2 text-right [direction:rtl]" : "items-start pr-2 text-left")}>
        <span className={cn("text-[clamp(.98rem,7cqw,1.3rem)] font-semibold leading-snug text-pretty", rtl ? "pl-12" : "pr-12")}>{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-1 font-bk-display text-[clamp(1.35rem,11cqw,2rem)] font-extrabold leading-tight text-bk-primary" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function NafnufHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-7 lg:mb-14", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.4rem] font-extrabold leading-[1.25] text-bk-primary lg:text-[6.5rem]">{heading}</h2>
      {subheading && <p className="mt-1 text-lg lg:mt-3 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const nafnufGrid: LookGrid = {
  Card: NafnufCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-9 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-16 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto max-w-[92rem]",
  Heading: NafnufHeading,
};
