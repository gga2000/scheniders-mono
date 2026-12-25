// Humra's product card: a photo with soft corners, and the product's own
// colours swiped over its foot, half on the photo and half on the page, the
// way shades are tried on paper. A product without colours has no swipes.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";
import { Smear } from "./smear";

/** More than these would cover the photo. */
const MOST = 4;

function HumraCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  const colours = productAxes(product).colour?.values.filter((c) => c.available) ?? [];
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-[#f6c9c3] lg:rounded-[2.25rem]">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 23vw, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className={cn("absolute bottom-3 z-[2] rounded-full shadow-[0_6px_16px_rgb(90_0_16/.35)] lg:bottom-4", rtl ? "left-3 lg:left-4" : "right-3 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
        {colours.length > 1 && (
          <div aria-hidden="true" className={cn("pointer-events-none absolute bottom-0 z-[1] flex translate-y-[30%] items-end gap-[2cqw]", rtl ? "right-[8cqw] flex-row-reverse" : "left-[8cqw]")}>
            {colours.slice(0, MOST).map((c, i) => (
              <Smear key={c.label} colour={c.hex} className={cn("w-[9cqw] drop-shadow-[0_1px_2px_rgb(60_0_10/.3)]", i % 2 === 1 && "translate-y-[8%]")} />
            ))}
          </div>
        )}
      </div>
      <StoreLink
        href={productHref(product)}
        className={cn("flex flex-col px-1 pt-3 lg:pt-4", colours.length > 1 && "pt-[calc(16cqw)] lg:pt-[calc(15cqw)]", rtl ? "items-start text-right [direction:rtl]" : "items-start text-left")}
      >
        <span className="text-[clamp(1rem,6.4cqw,1.3rem)] font-semibold leading-snug text-pretty">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-0.5 text-[clamp(1.3rem,9.4cqw,1.9rem)] font-extrabold leading-snug" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function HumraHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-8 lg:mb-14", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3rem] font-bold leading-[1.3] text-bk-primary lg:text-[6rem]">{heading}</h2>
      {subheading && <p className="mt-1 text-lg lg:mt-2 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const humraGrid: LookGrid = {
  Card: HumraCard,
  gridClassName:
    "grid grid-cols-2 gap-x-3.5 gap-y-9 [&:not(:has(>:nth-child(2)))]:grid-cols-1 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-14 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto w-full max-w-[96rem]",
  Heading: HumraHeading,
};
