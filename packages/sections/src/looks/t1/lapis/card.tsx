// =====================================================================
// Lapis — product card, grid, heading and category head
// =====================================================================
// A piece in its sunk well, its name and price centred under it like the
// label under a place in the tray, and a lot of air. Most wells are upright;
// every few pieces one runs wide. The rhythm lives in the grid's CSS
// (skin.ts), which also widens the last pieces so no row ends half empty.
// =====================================================================

import Image from "next/image";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPieces, formatPriceParts } from "../../../helpers/format";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { isOptimizableImageHost } from "../../../helpers/image";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { LookCardProps, LookGrid } from "../../types";
import { lapisString } from "./strings";

/** Places in a run of ten that the grid may draw wide on a phone. */
const MAY_BE_WIDE = new Set([0, 1, 3, 5, 6, 8]);

function LapisCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const name = cardName(product);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const price = formatPriceParts(product.price, locale);
  return (
    <article data-lapis-card={product.id} className="lz-card min-w-0">
      <StoreLink href={`/products/${encodeURIComponent(product.slug ?? product.id)}`} className="group block">
        <span className="lz-well lz-card-well">
          {product.image_url && (
            <Image
              src={product.image_url}
              alt={name}
              fill
              priority={priority}
              sizes={MAY_BE_WIDE.has(index % 10) ? "(max-width: 767px) 100vw, 50vw" : "(max-width: 767px) 50vw, 25vw"}
              unoptimized={!isOptimizableImageHost(product.image_url)}
              className={cn(
                "object-cover transition-transform duration-1000 ease-out motion-reduce:transition-none group-hover:scale-[1.05]",
                soldOut && "opacity-80",
              )}
            />
          )}
          <CardClip product={product} locale={locale} />
        </span>
        <span className="mt-4 block px-1 text-center md:mt-5">
          <span data-i18n-field className="line-clamp-2 text-balance font-bk-body text-[1.0625rem] font-medium leading-[1.65] text-bk-ink md:text-lg md:leading-[1.65]">
            {name}
          </span>
          <span className="mt-0.5 block font-bk-body text-base tabular-nums text-bk-ink/85">
            {soldOut ? (
              lapisString("sold_out", locale)
            ) : (
              <>
                <bdi>{price.amount}</bdi> <span className="text-[0.85em]">{price.currency}</span>
              </>
            )}
          </span>
          {low && <span className="mt-0.5 block font-bk-body text-[0.8125rem] text-bk-primary">{lapisString("last_left", locale, left)}</span>}
        </span>
      </StoreLink>
    </article>
  );
}

const TITLE = "text-balance font-bk-display font-medium text-bk-ink text-[1.875rem] leading-[1.35] md:text-[2.75rem] md:leading-[1.2]";

const LapisHeading: LookGrid["Heading"] = ({ heading, subheading, locale }) => (
  <div className={cn("mb-7 flex flex-col gap-1.5 md:mb-10", readsRtl(locale) && "[direction:rtl]")}>
    {heading && (
      <h2 data-i18n-field="heading_i18n" className={TITLE}>
        {heading}
      </h2>
    )}
    {subheading && (
      <p data-i18n-field="subheading_i18n" className="max-w-[46ch] font-bk-body text-[0.9375rem] leading-relaxed text-bk-ink-soft md:text-base">
        {subheading}
      </p>
    )}
  </div>
);

const LapisCategoryHead: LookGrid["CategoryHead"] = ({ ctx, count }) => {
  const { category } = ctx;
  if (!category) return null;
  const locale = ctx.runtime.locale;
  return (
    <div className={cn("mb-7 mt-2 md:mb-10 md:mt-6", readsRtl(locale) && "[direction:rtl]")}>
      <h1 className={cn(TITLE, "text-[2.25rem] md:text-[3.5rem]")}>{category.name}</h1>
      {category.description && (
        <p className="mt-1.5 max-w-[46ch] font-bk-body text-[0.9375rem] leading-relaxed text-bk-ink-soft md:text-base">{category.description}</p>
      )}
      <p className="mt-1.5 font-bk-body text-sm tabular-nums text-bk-ink-soft">{formatPieces(count, locale)}</p>
    </div>
  );
};

export const lapisGrid: LookGrid = {
  Card: LapisCard,
  gridClassName: "lz-grid",
  boxClassName: "mx-auto max-w-[var(--look-room,72rem)]",
  Heading: LapisHeading,
  CategoryHead: LapisCategoryHead,
};
