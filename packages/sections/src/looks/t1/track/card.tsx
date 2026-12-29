// =====================================================================
// The sport shop's card and the headings over its shelves
// =====================================================================
// A shelf is the pitch from above: mown in stripes, one to a column, with its
// lines painted on it, and the new pieces lie there like a team. A wide card
// has the centre circle, with the piece in it and the photo of a player
// wearing it; a narrow one keeps that photo for a mouse. Which card is wide is
// the grid's own business (shelf.css.ts), so both are always drawn.
// =====================================================================

import type { CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { CardClip } from "../../../helpers/clip-mark";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { FitLines, posterLines } from "../../../helpers/fit";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import type { LookCardProps, LookGrid } from "../../types";
import { inFigures } from "../figures";
import { secondPhoto } from "../photos";
import { toPiece } from "../piece";
import { Money } from "../pick.client";
import { QuickAdd } from "../pick.lazy";
import { kitWord } from "../words";
import { Patch } from "./patch";
import { TrackStyle } from "./skin";

const MAX_COLOURS = 5;
/** Letters after which a name stands smaller beside its photo. */
const LONG_NAME = 28;
/** A card's width on phones and on computers, in vw. */
const ROOM = [50, 25] as const;
/** Letters in one line of a shelf's title and of a department's name. */
const TITLE_LINE = 16;
const DEPARTMENT_LINE = 11;

function TrackCard({ product, locale, priority, lowStockThreshold, sizes }: LookCardProps) {
  const name = cardName(product);
  const { size, colour } = productAxes(product);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const colours = colour?.values.slice(0, MAX_COLOURS) ?? [];
  const worn = secondPhoto(product);
  const piece = toPiece(product);
  return (
    <article data-track-card={product.id} data-worn={worn ? "" : undefined} data-out={soldOut || undefined} className="t1k-card">
      <Patch name={name} image={product.image_url ?? ""} room={ROOM} sizes={sizes} worn={worn} alt={name} first={priority}>
        <CardClip product={product} locale={locale} />
      </Patch>
      <div className="t1k-card-words font-bk-body">
        <StoreLink href={`/products/${encodeURIComponent(product.slug ?? product.id)}`} data-i18n-field data-long={name.length > LONG_NAME || undefined} className="t1k-card-name font-bk-display">
          {name}
        </StoreLink>
        <p className="t1k-card-made">
          {size && size.values.length > 1 && (
            <span data-card-sizes>
              {size.values.map(({ label, available }) => {
                const Size = available ? "span" : "s";
                return (
                  <Size key={label} data-value={label} className={inFigures(label) ? "t1k-fig" : undefined}>
                    <bdi>{label}</bdi>
                  </Size>
                );
              })}
            </span>
          )}
          {colours.length > 1 && (
            <span data-card-colours aria-hidden="true">
              {colours.map((c) => (
                <i key={c.label} style={{ backgroundColor: c.hex }} />
              ))}
            </span>
          )}
        </p>
        <p className="t1k-card-cost">
          <Money amount={product.price} locale={locale} className="t1k-card-price font-bk-display" />
          {soldOut ? (
            <b data-stock-tag="sold_out">{kitWord("sold_out", locale)}</b>
          ) : (
            low && <b data-stock-tag="low">{kitWord("left", locale, { count: String(left) })}</b>
          )}
        </p>
        {piece && <QuickAdd piece={piece} locale={locale} className="t1k-card-plus" />}
      </div>
    </article>
  );
}

function TrackHeading({ heading, subheading, locale }: { heading: string; subheading: string; locale: LocaleCode }) {
  return (
    <div className={cn("t1k-head", readsRtl(locale) && "[direction:rtl]")}>
      <TrackStyle />
      {heading && (
        <h2 className="font-bk-display">
          <FitLines lines={posterLines(heading, TITLE_LINE, 2)} field="heading_i18n" />
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="t1k-sub font-bk-body">
          {subheading}
        </p>
      )}
    </div>
  );
}

/** A department opens on the wall: its name, and the ball beside it on the
 *  line. */
function TrackCategoryHead({ ctx }: { ctx: SectionRenderContext }) {
  const { category } = ctx;
  if (!category) return null;
  const lines = posterLines(category.name, DEPARTMENT_LINE, 2);
  return (
    <div className={cn("t1k-dept", readsRtl(ctx.runtime.locale) && "[direction:rtl]")}>
      <TrackStyle />
      <h1 className="font-bk-display" style={{ "--letters": Math.max(3, ...lines.map((l) => l.length)) } as CSSProperties}>
        <FitLines lines={lines} />
      </h1>
      <i aria-hidden="true" className="t1k-rolls" />
      {category.description && <p className="t1k-sub font-bk-body">{category.description}</p>}
    </div>
  );
}

export const trackGrid: LookGrid = {
  Card: TrackCard,
  gridClassName: "t1k-pitch",
  boxClassName: "t1k-field",
  moreClassName: "t1k-more font-bk-display",
  nearSizes: "(min-width: 1024px) 24vw, 33vw",
  Heading: TrackHeading,
  CategoryHead: TrackCategoryHead,
};
