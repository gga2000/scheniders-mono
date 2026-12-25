// =====================================================================
// The outfit look's product card and the headings over its grid
// =====================================================================
// A photo plate that touches its neighbours on every side, then the name
// and the price on one line, then the sizes that exist (one that is gone
// is struck through) and the colours as small squares. Tall and short
// plates alternate; the grid sets the heights (skin.tsx), so both columns
// end level. Server components: nothing here needs the browser.
// =====================================================================

import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { CardClip } from "../../../helpers/clip-mark";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { formatPriceParts } from "../../../helpers/format";
import { isOptimizableImageHost } from "../../../helpers/image";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import type { LookCardProps, LookGrid } from "../../types";
import { isCutOut } from "../cutout";
import { OutfitStyle } from "./skin";
import { outfitString } from "./strings";

const MAX_SIZES = 6;
const MAX_COLOURS = 4;

function OutfitCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const name = cardName(product);
  const { colour, size } = productAxes(product);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const price = formatPriceParts(product.price, locale);
  const sizes = size?.values.slice(0, MAX_SIZES) ?? [];
  const colours = colour?.values.slice(0, MAX_COLOURS) ?? [];
  return (
    <StoreLink href={`/products/${encodeURIComponent(product.slug ?? product.id)}`} data-outfit-card={product.id} className="t1o-card">
      <span className="t1o-card-photo" data-cut={isCutOut(product.image_url) || undefined}>
        {product.image_url && (
          <Image
            src={product.image_url}
            alt={name}
            fill
            priority={priority}
            sizes="(max-width: 767px) 50vw, 25vw"
            unoptimized={!isOptimizableImageHost(product.image_url)}
            className={cn("object-cover", soldOut && "opacity-50")}
          />
        )}
        <CardClip product={product} locale={locale} />
      </span>
      <span className="t1o-card-text font-bk-body">
        <span className="t1o-card-line">
          <span data-i18n-field className="line-clamp-2 min-w-0">
            {name}
          </span>
          <bdi className="whitespace-nowrap tabular-nums">
            {price.amount}
            <small className="ms-1 text-[0.75em]">{price.currency}</small>
          </bdi>
        </span>
        <span className="t1o-card-meta">
          {soldOut ? (
            <b data-stock-tag="sold_out" className="t1o-out font-medium">
              {outfitString("sold_out", locale)}
            </b>
          ) : (
            <span data-card-sizes className="flex flex-wrap gap-x-2">
              {sizes.map((s) => (s.available ? <bdi key={s.label}>{s.label}</bdi> : <s key={s.label}>{s.label}</s>))}
              {low && <b className="font-bold">{outfitString("low", locale, { count: left })}</b>}
            </span>
          )}
          {colours.length > 0 && (
            <span data-card-colours aria-hidden="true" className="flex shrink-0">
              {colours.map((c) => (
                <i key={c.label} className="block size-3" style={{ backgroundColor: c.hex }} />
              ))}
            </span>
          )}
        </span>
      </span>
    </StoreLink>
  );
}

function OutfitHeading({ heading, subheading, locale }: { heading: string; subheading: string; locale: LocaleCode }) {
  return (
    <div className={cn("t1o-head text-bk-ink", readsRtl(locale) && "[direction:rtl]")}>
      <OutfitStyle />
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="t1o-big font-bk-display">
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="max-w-sm font-bk-body text-[15px] font-medium leading-relaxed">
          {subheading}
        </p>
      )}
    </div>
  );
}

function OutfitCategoryHead({ ctx }: { ctx: SectionRenderContext; count: number }) {
  const { category } = ctx;
  if (!category) return null;
  const locale = ctx.runtime.locale;
  return (
    <div className={cn("t1o-head text-bk-ink", readsRtl(locale) && "[direction:rtl]")}>
      <OutfitStyle />
      <h1 className="t1o-big font-bk-display">{category.name}</h1>
      {category.description && (
        <p className="max-w-sm font-bk-body text-[15px] font-medium leading-relaxed">{category.description}</p>
      )}
    </div>
  );
}

export const outfitGrid: LookGrid = {
  Card: OutfitCard,
  gridClassName: "t1o-grid",
  boxClassName: "t1o-box",
  Heading: OutfitHeading,
  CategoryHead: OutfitCategoryHead,
};
