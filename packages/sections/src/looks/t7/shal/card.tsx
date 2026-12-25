// Shal's product card: the photo hangs like a scarf. Its foot is one slow
// wave that runs along as the card comes past, and its colours lie under it
// as cut samples.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";
import { tell } from "../tell";

const MOST = 5;

function ShalCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  const colours = productAxes(product).colour?.values ?? [];
  const more = colours.length - MOST;
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group block">
          <div className="scarf-photo relative aspect-[3/4.1] overflow-hidden rounded-t-[1.5rem] bg-bk-surface-alt lg:rounded-t-[2.25rem]">
            <ProductPhoto
              product={product}
              priority={priority}
              sizes="(min-width:1024px) 25vw, 50vw"
              className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
            />
            <CardClip product={product} locale={locale} />
          </div>
        </StoreLink>
        <div className={cn("absolute bottom-0 z-[2] translate-y-[12%] rounded-full", rtl ? "left-2 lg:left-4" : "right-2 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("flex flex-1 flex-col items-start px-0.5 pt-2.5 lg:pt-4", rtl ? "text-right [direction:rtl]" : "text-left")}>
        <span className={cn("text-[clamp(1rem,7cqw,1.3rem)] font-semibold leading-snug text-pretty", rtl ? "pl-12" : "pr-12")}>{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-1 font-bk-display text-[clamp(1.2rem,9.4cqw,1.8rem)] font-bold leading-tight" showOff />
        {colours.length > 0 && (
          <span role="img" aria-label={`${tell(locale, "الألوان", "Colours", "ڕەنگەکان")}: ${colours.map((c) => c.label).join(", ")}`} className="mt-2.5 flex items-center gap-1 [--tooth:5px]">
            {colours.slice(0, MOST).map((c) => (
              <span key={c.label} aria-hidden="true" className="drop-shadow-[0_1px_1px_rgb(43_12_77/.4)]">
                <span className={cn("sample block h-[1.9rem] w-[1.55rem] lg:h-10 lg:w-8", !c.available && "opacity-35")} style={{ backgroundColor: c.hex }} />
              </span>
            ))}
            {more > 0 && <span aria-hidden="true" dir="ltr" className="px-1 text-sm font-semibold">+{more}</span>}
          </span>
        )}
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function ShalHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-8 lg:mb-14", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.6rem] font-bold leading-[1.45] lg:text-[7rem]">{heading}</h2>
      {subheading && <p className="text-lg lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const shalGrid: LookGrid = {
  Card: ShalCard,
  gridClassName: "grid grid-cols-2 gap-x-3.5 gap-y-10 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-20 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto max-w-[92rem]",
  Heading: ShalHeading,
};
