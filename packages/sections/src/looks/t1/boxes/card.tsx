// =====================================================================
// The Boxes product card and the headings over its shelves
// =====================================================================
// The catalogue is a wall of shelves. Each piece stands on its own closed
// box, and the box's label carries what a label carries: the name, the
// sizes with the sold ones struck through, the price, and a + that puts the
// piece in the bag. With a mouse the sizes on the label are buttons: one
// click adds that size. A photo with a background stands on the box as a
// print; a piece saved without a photo stands there as its own name.
// =====================================================================

import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { CardClip } from "../../../helpers/clip-mark";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { Fit, posterLines } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import type { LookCardProps, LookGrid } from "../../types";
import { isCutOut, isWideCutOut } from "../cutout";
import { secondPhoto } from "../photos";
import { toPiece } from "../piece";
import { Money } from "../pick.client";
import { QuickAdd } from "../pick.lazy";
import { kitWord } from "../words";
import { boxTone, gridTone } from "./box-parts";
import { BoxesStyle } from "./skin";

const MAX_COLOURS = 5;
/** Letters in one line of a name that stands in for a missing photo. */
const BLANK_LINE = 8;
const SIZES = "(max-width: 767px) 50vw, 25vw";

function BoxCard({ product, locale, index, priority, lowStockThreshold, sizes = SIZES }: LookCardProps) {
  const name = cardName(product);
  const axes = productAxes(product);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const colours = axes.colour?.values.slice(0, MAX_COLOURS) ?? [];
  const worn = secondPhoto(product);
  const piece = toPiece(product);
  return (
    <article data-box-card={product.id} data-out={soldOut || undefined} className="t1b-card">
      <div className="t1b-card-photo" data-cut={isCutOut(product.image_url) || undefined} data-wide={isWideCutOut(product.image_url) || undefined}>
        {worn && !soldOut && (
          <span className="t1b-card-worn">
            <span>
              <Image src={worn} alt="" fill sizes={sizes} unoptimized={!isOptimizableImageHost(worn)} className="object-cover" />
            </span>
          </span>
        )}
        {product.image_url ? (
          <span className="t1b-card-piece">
            <Image src={product.image_url} alt={name} fill priority={priority} sizes={sizes} unoptimized={!isOptimizableImageHost(product.image_url)} />
            <CardClip product={product} locale={locale} />
          </span>
        ) : (
          <span className="t1b-card-blank font-bk-display">
            {posterLines(name, BLANK_LINE, 3).map((line) => (
              <Fit key={line} text={line} ghost />
            ))}
          </span>
        )}
      </div>
      <div data-tone={gridTone(index)} className="t1b-card-box">
        <span className="t1b-lid" />
        <div className="t1b-front">
          <div className="t1b-tag t1b-card-tag font-bk-body">
            <StoreLink href={`/products/${encodeURIComponent(product.slug ?? product.id)}`} data-i18n-field className="t1b-card-name">
              {name}
            </StoreLink>
            {axes.size && axes.size.values.length > 1 ? (
              <p data-box-sizes className="t1b-card-sizes font-bk-display">
                {axes.size.values.map((s) => (s.available ? <bdi key={s.label}>{s.label}</bdi> : <s key={s.label}><bdi>{s.label}</bdi></s>))}
              </p>
            ) : (
              colours.length > 1 && (
                <p data-card-colours aria-hidden="true" className="t1b-card-sizes">
                  {colours.map((c) => (
                    <i key={c.label} style={{ backgroundColor: c.hex }} />
                  ))}
                </p>
              )
            )}
            <p className="t1b-card-cost">
              <Money amount={product.price} locale={locale} className="t1b-card-price font-bk-display" />
              {soldOut ? (
                <b data-stock-tag="sold_out">{kitWord("sold_out", locale)}</b>
              ) : (
                low && <b data-stock-tag="low">{kitWord("left", locale, { count: String(left) })}</b>
              )}
            </p>
            {piece && <QuickAdd piece={piece} locale={locale} className="t1b-card-plus" />}
          </div>
        </div>
      </div>
    </article>
  );
}

function BoxHeading({ heading, subheading, locale }: { heading: string; subheading: string; locale: LocaleCode }) {
  return (
    <div className={cn("t1b-head text-bk-ink", readsRtl(locale) && "[direction:rtl]")}>
      <BoxesStyle />
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="t1b-big font-bk-display">
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="t1b-sub font-bk-body">
          {subheading}
        </p>
      )}
    </div>
  );
}

/** Letters in one line of a department's name on its box. */
const TITLE_LINE = 13;

/** A department opens under one long box with its name on the label. */
function BoxCategoryHead({ ctx }: { ctx: SectionRenderContext }) {
  const { category } = ctx;
  if (!category) return null;
  const { locale } = ctx.runtime;
  return (
    <div data-tone={boxTone(1)} className={cn("t1b-dept text-bk-ink", readsRtl(locale) && "[direction:rtl]")}>
      <BoxesStyle />
      <span className="t1b-lid" />
      <div className="t1b-front">
        <div className="t1b-tag">
          <h1 className="font-bk-display">
            {posterLines(category.name, TITLE_LINE, 2).map((line) => (
              <Fit key={line} text={line} />
            ))}
          </h1>
          {category.description && <p className="t1b-sub font-bk-body">{category.description}</p>}
        </div>
      </div>
    </div>
  );
}

export const boxesGrid: LookGrid = {
  Card: BoxCard,
  gridClassName: "t1b-shelves",
  boxClassName: "t1b-wall",
  moreClassName: "t1b-more font-bk-display",
  nearSizes: "(min-width: 1024px) 24vw, 33vw",
  Heading: BoxHeading,
  CategoryHead: BoxCategoryHead,
};
