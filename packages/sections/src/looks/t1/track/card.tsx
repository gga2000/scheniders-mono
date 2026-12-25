// The Track card: the photo fills its lane edge to edge, then the name, the
// price and the sizes as a row of painted numbers. The size the shopper took
// is painted solid by the header (LaneMark), so this stays a server
// component with no code of its own in the browser.

import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { LookCardProps } from "../../types";
import { isCutOut } from "../cutout";
import type { SectionRenderContext } from "../../../_types";
import { chromeString } from "../../../helpers/chrome-strings";
import { CardClip } from "../../../helpers/clip-mark";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { formatPrice } from "../../../helpers/format";
import { isOptimizableImageHost } from "../../../helpers/image";
import { MaterialIcon } from "../../../helpers/primitives";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import { GRID_CSS } from "./grid.css";
import { pieces, trackString } from "./strings";

const MAX_SIZES = 8;

function GridStyle() {
  return (
    <style href="bk-track-grid" precedence="bk-sections">
      {GRID_CSS}
    </style>
  );
}

export function TrackCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const name = cardName(product);
  const sizes = productAxes(product).size?.values.slice(0, MAX_SIZES) ?? [];
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  return (
    <article className="tk-card" data-track-card>
      <GridStyle />
      <span className="tk-card-photo" data-cut={isCutOut(product.image_url) || undefined}>
        {product.image_url && (
          <Image
            src={product.image_url}
            alt={name}
            fill
            priority={priority}
            sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
            unoptimized={!isOptimizableImageHost(product.image_url)}
            className={cn("object-cover", soldOut && "opacity-50")}
          />
        )}
        <CardClip product={product} locale={locale} />
      </span>
      <div className="tk-card-body">
        <StoreLink href={`/products/${encodeURIComponent(product.slug ?? product.id)}`} className="tk-card-link">
          <span className="tk-card-name" data-i18n-field>
            {name}
          </span>
        </StoreLink>
        <bdi className="tk-card-price">{formatPrice(product.price, locale)}</bdi>
        {(soldOut || low) && (
          <span className="tk-card-stock">{soldOut ? trackString("sold_out", locale) : trackString("left", locale, { count: left })}</span>
        )}
        {sizes.length > 0 && !soldOut && (
          <ul className="tk-sizes" aria-label={trackString("sizes", locale)}>
            {sizes.map((s) => (
              <li key={s.label} data-tk-size={s.label} data-tk-stock={s.available ? "in" : "out"}>
                <bdi>{s.label}</bdi>
                {!s.available && <span className="sr-only"> {trackString("size_out", locale)}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

/** Letters the painted word is fitted to: a short word stays inside its lane
 *  instead of growing past it, a long one breaks into lines at a readable size. */
export function wordLength(text: string): number {
  return Math.min(16, Math.max(3, [...text].length));
}

export function TrackHeading({ heading, subheading, eyebrow, locale }: { heading: string; subheading: string; eyebrow: string; locale: LocaleCode }) {
  return (
    <div className={cn("tk-word-box", readsRtl(locale) && "[direction:rtl]")}>
      <GridStyle />
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="tk-word" style={{ "--len": wordLength(heading) } as React.CSSProperties}>
          {heading}
        </h2>
      )}
      {(subheading || eyebrow) && (
        <p data-i18n-field={subheading ? "subheading_i18n" : "eyebrow_i18n"} className="tk-word-sub">
          {subheading || eyebrow}
        </p>
      )}
    </div>
  );
}

export function TrackCategoryHead({ ctx, count }: { ctx: SectionRenderContext; count: number }) {
  const locale = ctx.runtime.locale;
  const category = ctx.category;
  if (!category) return null;
  const rtl = readsRtl(locale);
  return (
    <div className={cn("tk-word-box", rtl && "[direction:rtl]")}>
      <GridStyle />
      <div className="tk-crumb">
        <StoreLink href="/products">
          <MaterialIcon name={rtl ? "chevron_right" : "chevron_left"} className="text-xl" />
          {chromeString("shop_all", locale)}
        </StoreLink>
        <span>{pieces(count, locale)}</span>
      </div>
      <h1 className="tk-word" style={{ "--len": wordLength(category.name) } as React.CSSProperties}>
        {category.name}
      </h1>
      {category.description && <p className="tk-word-sub">{category.description}</p>}
    </div>
  );
}
