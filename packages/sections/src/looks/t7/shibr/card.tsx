// Shibr's product card: every photo has the bear's two ears behind its upper
// corners. They come up as the card comes into the window, and prick up
// under a mouse. The ages it is made for stand under it.

import Image from "next/image";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";
import { sizeRow } from "../size-row";
import { tell } from "../tell";
import { PHOTOS } from "./bear";

const chipWidth = (label: string) => Math.max(30, label.length * 7.4 + 16) + 4;

const Ear = ({ side }: { side: "left" | "right" }) => (
  <Image src={`${PHOTOS}/ear-${side}.webp`} alt="" width={side === "left" ? 119 : 123} height={126} sizes="120px" className={cn("ear absolute", side === "left" ? "ear-l" : "ear-r")} />
);

function ShibrCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  const { shown, more } = sizeRow(productAxes(product).size?.values ?? [], chipWidth);
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group block">
          <Ear side="left" />
          <Ear side="right" />
          <div className="relative aspect-[3/4] overflow-hidden rounded-[1.75rem] bg-bk-surface-alt lg:rounded-[2.75rem]">
            <ProductPhoto
              product={product}
              priority={priority}
              sizes="(min-width:1024px) 25vw, 50vw"
              className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
            />
            <CardClip product={product} locale={locale} />
          </div>
        </StoreLink>
        <div className={cn("absolute bottom-2 z-[2] rounded-full lg:bottom-4", rtl ? "left-2 lg:left-4" : "right-2 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("relative flex flex-1 flex-col items-start px-1", rtl ? "text-right [direction:rtl]" : "text-left")}>
        <span className="mt-3 text-[clamp(1rem,7.2cqw,1.35rem)] font-bold leading-snug text-pretty lg:mt-5">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-0.5 font-bk-display text-[clamp(1.35rem,10.5cqw,2rem)] font-black leading-tight" showOff />
        {shown.length > 0 && (
          <span role="img" aria-label={`${tell(locale, "الأعمار والمقاسات", "Ages and sizes", "تەمەن و قەبارەکان")}: ${shown.map((s) => s.label).join(", ")}`} className="mt-2 flex gap-1 lg:gap-1.5">
            {shown.map((s) => (
              <span
                key={s.label}
                aria-hidden="true"
                dir="ltr"
                data-size={s.available ? s.label : undefined}
                className={cn("flex h-7 min-w-[1.9rem] items-center justify-center rounded-full bg-[#ffd862] px-2 text-[.8rem] font-bold leading-none lg:h-9 lg:px-3 lg:text-base", !s.available && "bg-bk-surface-alt text-bk-ink/60 line-through")}
              >
                {s.label}
              </span>
            ))}
            {more > 0 && <span aria-hidden="true" dir="ltr" className="flex h-7 items-center text-xs font-bold lg:h-9 lg:text-sm">+{more}</span>}
          </span>
        )}
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function ShibrHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-14 lg:mb-24", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[4.2rem] font-black leading-[1.25] lg:text-[8rem]">{heading}</h2>
      {subheading && <p className="text-lg font-medium lg:mt-2 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const shibrGrid: LookGrid = {
  Card: ShibrCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-14 pt-8 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-24 lg:pt-12 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto max-w-[92rem]",
  Heading: ShibrHeading,
};
