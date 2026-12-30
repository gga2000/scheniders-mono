// =====================================================================
// The outfit look's product card and the headings over its grid
// =====================================================================
// Flat tiles that touch on every side, in two pinks by turns: the piece
// large, its name, its sizes, its price in heavy numbers and a + that adds
// it. Under a mouse the piece is seen worn (its second photo) and its sizes
// come up over the photo, one tap each. The grid's shape is in skin.tsx: on the home page the
// odd tiles out become big photos, so no row ends with a hole.
// =====================================================================

import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { CardClip } from "../../../helpers/clip-mark";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { isOptimizableImageHost } from "../../../helpers/image";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import type { LookCardProps, LookGrid } from "../../types";
import { isCutOut, isWideCutOut } from "../cutout";
import { Fit, posterLines } from "../../../helpers/fit";
import { secondPhoto } from "../photos";
import { toPiece } from "../piece";
import { Money } from "../pick.client";
import { QuickAdd } from "../pick.lazy";
import { OutfitStyle } from "./skin";
import { outfitString } from "./strings";

const MAX_COLOURS = 4;
/** Letters in one line of a name that stands in for a missing photo. */
const BLANK_LINE = 7;
/** The tiles skin.tsx may draw big on the home page, by position. */
const BIG = new Set([0, 7]);
const gridSizes = (index: number) => (BIG.has(index) ? "(max-width: 767px) 100vw, 50vw" : "(max-width: 767px) 50vw, 25vw");

function OutfitCard({ product, locale, index, priority, lowStockThreshold, sizes = gridSizes(index) }: LookCardProps) {
  const name = cardName(product);
  const { size, colour } = productAxes(product);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const colours = colour?.values.slice(0, MAX_COLOURS) ?? [];
  const worn = secondPhoto(product);
  const piece = toPiece(product);
  return (
    <article data-outfit-card={product.id} className="t1o-card">
      <div className="t1o-card-photo" data-cut={isCutOut(product.image_url) || undefined} data-wide={isWideCutOut(product.image_url) || undefined}>
        {product.image_url ? (
          <Image
            src={product.image_url}
            alt={name}
            fill
            priority={priority}
            sizes={sizes}
            unoptimized={!isOptimizableImageHost(product.image_url)}
            className={cn("object-cover", soldOut && "opacity-50")}
          />
        ) : (
          // Saved without a photo: its name is the picture.
          <span className="t1o-card-blank font-bk-display">
            {posterLines(name, BLANK_LINE, 3).map((line) => (
              <Fit key={line} text={line} ghost />
            ))}
          </span>
        )}
        <CardClip product={product} locale={locale} />
        {worn && !soldOut && (
          <Image src={worn} alt="" fill sizes={sizes} unoptimized={!isOptimizableImageHost(worn)} className="t1o-card-worn object-cover" />
        )}
      </div>
      <div className="t1o-card-text font-bk-body">
        <StoreLink href={`/products/${encodeURIComponent(product.slug ?? product.id)}`} data-i18n-field className="t1o-card-name">
          {name}
        </StoreLink>
        {size && size.values.length > 1 && (
          <p data-card-sizes className="t1o-card-sizes">
            {size.values.map((s) => (s.available ? <bdi key={s.label}>{s.label}</bdi> : <s key={s.label}><bdi>{s.label}</bdi></s>))}
          </p>
        )}
        <p className="t1o-card-line">
          <Money amount={product.price} locale={locale} className="t1o-card-price" />
          {soldOut ? (
            <b data-stock-tag="sold_out">{outfitString("sold_out", locale)}</b>
          ) : (
            low && <b>{outfitString("low", locale, { count: left })}</b>
          )}
          {colours.length > 1 && (
            <span data-card-colours aria-hidden="true" className="flex">
              {colours.map((c) => (
                <i key={c.label} style={{ backgroundColor: c.hex }} />
              ))}
            </span>
          )}
        </p>
      </div>
      {piece && <QuickAdd piece={piece} locale={locale} className="t1o-card-plus" />}
    </article>
  );
}

/** Letters in one line of a page's poster title on a phone. */
const TITLE_LINE = 13;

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
        <p data-i18n-field="subheading_i18n" className="t1o-sub font-bk-body">
          {subheading}
        </p>
      )}
    </div>
  );
}

function OutfitCategoryHead({ ctx }: { ctx: SectionRenderContext; count: number }) {
  const { category } = ctx;
  if (!category) return null;
  const lines = posterLines(category.name, TITLE_LINE, 2);
  return (
    <div className={cn("t1o-title text-bk-ink", readsRtl(ctx.runtime.locale) && "[direction:rtl]")}>
      <OutfitStyle />
      <h1 className="font-bk-display">
        {lines.map((line) => (
          <Fit key={line} text={line} />
        ))}
      </h1>
      {category.description && <p className="t1o-sub font-bk-body">{category.description}</p>}
    </div>
  );
}

export const outfitGrid: LookGrid = {
  Card: OutfitCard,
  gridClassName: "t1o-grid",
  boxClassName: "t1o-box",
  moreClassName: "t1o-more font-bk-body",
  nearSizes: "(min-width: 1024px) 24vw, 33vw",
  Heading: OutfitHeading,
  CategoryHead: OutfitCategoryHead,
};
