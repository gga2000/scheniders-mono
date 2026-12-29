// =====================================================================
// The abaya card and the headings over its rails
// =====================================================================
// The catalogue is a wall of brass rails: each row of pieces hangs from one
// that runs across the screen, in the same sun as the opening. A garment cut
// out of its photo hangs from its own hanger, any other photo is a print on
// clips. A wide card hangs the piece and, beside it, the photo of a woman
// wearing it; a narrow one keeps that photo on the other side of the hanger,
// for a mouse to turn. Which card is wide is the grid's own business
// (shelf.css.ts), so both are always drawn.
// =====================================================================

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
import { secondPhoto } from "../photos";
import { toPiece } from "../piece";
import { Money } from "../pick.client";
import { QuickAdd } from "../pick.lazy";
import { kitWord } from "../words";
import { Bay } from "./bay";
import { RailStyle } from "./skin";

const MAX_COLOURS = 5;
/** Letters after which a name stands smaller beside its photo. */
const LONG_NAME = 28;
/** A card's width on phones and on computers, in vw. */
const ROOM = [50, 25] as const;

function RailCard({ product, locale, priority, lowStockThreshold, sizes }: LookCardProps) {
  const name = cardName(product);
  const { size, colour } = productAxes(product);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const colours = colour?.values.slice(0, MAX_COLOURS) ?? [];
  const worn = secondPhoto(product);
  const piece = toPiece(product);
  return (
    <article data-rail-card={product.id} data-worn={worn ? "" : undefined} data-out={soldOut || undefined} className="t1r-card">
      <Bay name={name} image={product.image_url ?? ""} room={ROOM} sizes={sizes} worn={worn} alt={name} first={priority}>
        <CardClip product={product} locale={locale} />
      </Bay>
      <div className="t1r-card-words font-bk-body">
        <StoreLink href={`/products/${encodeURIComponent(product.slug ?? product.id)}`} data-i18n-field data-long={name.length > LONG_NAME || undefined} className="t1r-card-name font-bk-display">
          {name}
        </StoreLink>
        <p className="t1r-card-made">
          {size && size.values.length > 1 && (
            <span data-card-sizes>
              {size.values.map((s) => (s.available ? <bdi key={s.label} data-value={s.label}>{s.label}</bdi> : <s key={s.label} data-value={s.label}><bdi>{s.label}</bdi></s>))}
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
        <p className="t1r-card-cost">
          <Money amount={product.price} locale={locale} className="t1r-card-price font-bk-display" />
          {soldOut ? (
            <b data-stock-tag="sold_out">{kitWord("sold_out", locale)}</b>
          ) : (
            low && <b data-stock-tag="low">{kitWord("left", locale, { count: String(left) })}</b>
          )}
        </p>
        {piece && <QuickAdd piece={piece} locale={locale} her className="t1r-card-plus" />}
      </div>
    </article>
  );
}

function RailHeading({ heading, subheading, locale }: { heading: string; subheading: string; locale: LocaleCode }) {
  return (
    <div className={cn("t1r-head", readsRtl(locale) && "[direction:rtl]")}>
      <RailStyle />
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="t1r-big font-bk-display">
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="t1r-sub font-bk-body">
          {subheading}
        </p>
      )}
    </div>
  );
}

/** Letters in one line of a department's name. */
const TITLE_LINE = 11;

/** A department opens on the wall, its name as large as the screen allows. */
function RailCategoryHead({ ctx }: { ctx: SectionRenderContext }) {
  const { category } = ctx;
  if (!category) return null;
  return (
    <div className={cn("t1r-dept", readsRtl(ctx.runtime.locale) && "[direction:rtl]")}>
      <RailStyle />
      <h1 className="font-bk-display">
        <FitLines lines={posterLines(category.name, TITLE_LINE, 2)} />
      </h1>
      {category.description && <p className="t1r-sub font-bk-body">{category.description}</p>}
    </div>
  );
}

export const railGrid: LookGrid = {
  Card: RailCard,
  gridClassName: "t1r-shelves",
  boxClassName: "t1r-wall",
  moreClassName: "t1r-more font-bk-display",
  nearSizes: "(min-width: 1024px) 24vw, 33vw",
  Heading: RailHeading,
  CategoryHead: RailCategoryHead,
};
