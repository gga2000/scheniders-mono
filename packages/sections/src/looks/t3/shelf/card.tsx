// Shelf's product card: a line on a list. Photo, name, one fact, price and
// the add button, all on one row, so a shopper with a list is done fast.

import type { LookCardProps, LookGrid } from "../../types";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, cardLine, productHref } from "../shared";

function ShelfCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("flex items-center gap-3 rounded-bk-card bg-bk-surface-alt p-2.5 shadow-[0_1px_0_rgb(8_57_44/0.08),0_0_0_1px_rgb(8_57_44/0.07)]", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <StoreLink href={productHref(product)} aria-label={product.name} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-[#e3f1ea] lg:h-28 lg:w-28">
        <ProductPhoto product={product} priority={priority} sizes="112px" className="mix-blend-multiply" />
      </StoreLink>
      <StoreLink href={productHref(product)} className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[1.05rem] font-bold leading-snug text-pretty">{cardName(product)}</span>
        {line && <span className="line-clamp-1 text-sm text-bk-ink-soft">{line}</span>}
        <LookPrice product={product} locale={locale} className="mt-1 text-lg font-bold" />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
      <CardBuy product={product} locale={locale} />
    </article>
  );
}

function ShelfHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-5 pt-4", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[2.1rem] font-bold leading-tight lg:text-5xl">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft">{subheading}</p>}
    </div>
  );
}

export const shelfGrid: LookGrid = {
  Card: ShelfCard,
  gridClassName: "grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:gap-4",
  Heading: ShelfHeading,
};
