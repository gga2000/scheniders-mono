// =====================================================================
// The Lapis product card and the headings over its trays
// =====================================================================
// The catalogue is a jeweller's tray: every piece lies in a sunk place of its
// own, under the same sun as the opening. A cut-out lies on the cloth, any
// other photo fills its place, and a piece saved without a photo is a gold
// plate with its name on it. The first place of a tray is a large one: there
// a cut-out makes room for its next photo, the piece being worn. Which place
// is how large is the grid's own business (skin.tsx).
// =====================================================================

import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { CardClip } from "../../../helpers/clip-mark";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { FitLines, posterLines } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import type { LookCardProps, LookGrid } from "../../types";
import { isCutOut } from "../cutout";
import { secondPhoto } from "../photos";
import { toPiece } from "../piece";
import { Money } from "../pick.client";
import { QuickAdd } from "../pick.lazy";
import { stated } from "../stated";
import { kitWord } from "../words";
import { Lying } from "./lying";
import { LapisStyle } from "./skin";

const MAX_COLOURS = 5;
const SMALL = "(max-width: 767px) 50vw, 33vw";
const LARGE = "(max-width: 767px) 100vw, 50vw";
/** The place that lies across a phone's tray in a catalogue (skin.tsx). */
const FIFTH = "(max-width: 767px) 100vw, 33vw";

function LapisCard({ product, locale, index, priority, lowStockThreshold, sizes = index === 0 ? LARGE : index === 4 ? FIFTH : SMALL }: LookCardProps) {
  const name = cardName(product);
  const image = product.image_url;
  const cut = isCutOut(image);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const colours = productAxes(product).colour?.values.slice(0, MAX_COLOURS) ?? [];
  const worn = secondPhoto(product);
  // What a jeweller is asked first: the karat (or the metal, when it has none) and the weight.
  const made = [stated(product, "karat", locale) || stated(product, "metal", locale), stated(product, "weight", locale)].filter(Boolean);
  const piece = toPiece(product);
  return (
    <article data-lapis-card={product.id} data-out={soldOut || undefined} className="t1l-well">
      <div className="t1l-well-photo" data-cut={cut || undefined}>
        {image ? (
          <span className="t1l-well-piece">
            <Image src={image} alt={name} fill priority={priority} sizes={sizes} unoptimized={!isOptimizableImageHost(image)} />
            <CardClip product={product} locale={locale} />
          </span>
        ) : (
          <Lying name={name} image="" sizes={sizes} />
        )}
        {image && worn && (
          <span className="t1l-well-worn">
            <Image src={worn} alt="" fill sizes={index === 0 ? LARGE : "(max-width: 767px) 100vw, 33vw"} unoptimized={!isOptimizableImageHost(worn)} />
          </span>
        )}
      </div>
      <div className="t1l-well-words font-bk-body">
        <StoreLink href={`/products/${encodeURIComponent(product.slug ?? product.id)}`} data-i18n-field className="t1l-well-name">
          {name}
        </StoreLink>
        {made.length > 0 && (
          <p className="t1l-well-made">
            {made.map((m) => (
              <bdi key={m}>{m}</bdi>
            ))}
          </p>
        )}
        {colours.length > 1 && (
          <p data-card-colours aria-hidden="true" className="t1l-well-made">
            {colours.map((c) => (
              <i key={c.label} style={{ backgroundColor: c.hex }} />
            ))}
          </p>
        )}
        <p className="t1l-well-cost">
          <Money amount={product.price} locale={locale} className="t1l-well-price" />
          {soldOut ? (
            <b data-stock-tag="sold_out">{kitWord("sold_out", locale)}</b>
          ) : (
            low && <b data-stock-tag="low">{kitWord("left", locale, { count: String(left) })}</b>
          )}
        </p>
        {piece && <QuickAdd piece={piece} locale={locale} className="t1l-well-plus" />}
      </div>
    </article>
  );
}

function LapisHeading({ heading, subheading, locale }: { heading: string; subheading: string; locale: LocaleCode }) {
  return (
    <div className={cn("t1l-head", readsRtl(locale) && "[direction:rtl]")}>
      <LapisStyle />
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="t1l-big font-bk-display">
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="t1l-sub font-bk-body">
          {subheading}
        </p>
      )}
    </div>
  );
}

/** Letters in one line of a department's name. */
const TITLE_LINE = 11;

/** A department opens on the velvet, with one of its own pieces on it: the
 *  last one with a photo, as the first is the large one right below. */
function LapisCategoryHead({ ctx }: { ctx: SectionRenderContext }) {
  const { category } = ctx;
  if (!category) return null;
  const { locale } = ctx.runtime;
  const here = new Set(ctx.category_product_ids?.[category.id]);
  const lying = ctx.products.filter((p) => p.image_url && here.has(p.id)).slice(1).at(-1);
  return (
    <div data-piece={lying ? "" : undefined} className={cn("t1l-dept", readsRtl(locale) && "[direction:rtl]")}>
      <LapisStyle />
      {lying?.image_url && (
        <span className="t1l-dept-piece">
          <Lying name="" image={lying.image_url} sizes="(max-width: 1023px) 45vw, 30vw" />
        </span>
      )}
      <h1 className="font-bk-display">
        <FitLines lines={posterLines(category.name, TITLE_LINE, 2)} />
      </h1>
      {category.description && <p className="t1l-sub font-bk-body">{category.description}</p>}
    </div>
  );
}

export const lapisGrid: LookGrid = {
  Card: LapisCard,
  gridClassName: "t1l-wells",
  boxClassName: "t1l-case",
  moreClassName: "t1l-more font-bk-display",
  nearSizes: "(min-width: 1024px) 24vw, 33vw",
  Heading: LapisHeading,
  CategoryHead: LapisCategoryHead,
};
