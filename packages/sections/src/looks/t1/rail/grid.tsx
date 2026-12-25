// The rail look's card, grid and headings. Each row of the grid has the
// rail as its top edge and the pieces hang from it; centred under each, the name, the price and the sizes it comes in (one
// that is gone is struck through, never hidden).

import { formatPrice } from "../../../helpers/format";
import { chromeString } from "../../../helpers/chrome-strings";
import { CardClip } from "../../../helpers/clip-mark";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import type { LookCardProps, LookGrid } from "../../types";
import { HungPhoto, RailLine, RailStyle } from "./parts";
import { railString } from "./strings";
import { GRID_CSS } from "./styles";

/** One length for all, so the names under a rail share a line. */
const LENGTH = 0.56;
const CLIP_LENGTH = 0.7;
const MAX_SIZES = 5;

function RailCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const name = cardName(product);
  const { size, colour } = productAxes(product);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const sizes = size?.values.slice(0, MAX_SIZES) ?? [];
  const colours = colour && colour.values.length > 1 ? colour.values.slice(0, 5) : [];
  return (
    <article className="ra-card">
      <RailStyle />
      <style href="bk-t1-rail-grid" precedence="bk-sections">
        {GRID_CSS}
      </style>
      <RailLine />
      <StoreLink
        href={`/products/${encodeURIComponent(product.slug ?? product.id)}`}
        className="block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bk-primary"
      >
        <HungPhoto
          src={product.image_url}
          alt={name}
          ratio={LENGTH}
          clipRatio={CLIP_LENGTH}
          sizes="(max-width: 767px) 60vw, (max-width: 1023px) 36vw, 26vw"
          priority={priority}
          faded={soldOut}
        >
          <CardClip product={product} locale={locale} />
        </HungPhoto>
        <span className={cn("mt-4 block text-center", readsRtl(locale) && "[direction:rtl]")}>
          <span data-i18n-field className="line-clamp-2 font-bk-display text-[17px] leading-[1.65] text-bk-ink lg:text-[19px]">
            {name}
          </span>
          <span className="mt-0.5 flex flex-wrap items-baseline justify-center gap-x-3 font-bk-body text-[15px] text-bk-ink">
            <bdi className="tabular-nums">{formatPrice(product.price, locale)}</bdi>
            {(soldOut || low) && (
              <span className="text-[13px] text-bk-danger">
                {soldOut ? railString("sold_out", locale) : railString("left", locale, left)}
              </span>
            )}
          </span>
          {(sizes.length > 0 || colours.length > 0) && (
            <span className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
              {sizes.length > 0 && (
                <span className="flex gap-2.5 font-bk-body text-sm tabular-nums text-bk-ink">
                  {sizes.map((s) => (
                    <bdi key={s.label} className={cn(!s.available && "line-through opacity-60")}>
                      {s.label}
                    </bdi>
                  ))}
                </span>
              )}
              {colours.length > 0 && (
                <span aria-hidden="true" className="flex gap-1.5">
                  {colours.map((c) => (
                    <span
                      key={c.label}
                      className={cn("h-3.5 w-2.5", !c.available && "opacity-30")}
                      style={{ backgroundColor: c.hex, boxShadow: "inset 0 0 0 1px rgb(44 49 21 / .18)" }}
                    />
                  ))}
                </span>
              )}
            </span>
          )}
        </span>
      </StoreLink>
    </article>
  );
}

const RailHeading: NonNullable<LookGrid["Heading"]> = ({ heading, subheading, locale }) => (
  <div className={cn("mb-5 lg:mb-8", readsRtl(locale) ? "[direction:rtl] text-right" : "text-left")}>
    {heading && (
      <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[32px] leading-[1.6] text-bk-ink lg:text-[48px] lg:leading-[1.5]">
        {heading}
      </h2>
    )}
    {subheading && (
      <p data-i18n-field="subheading_i18n" className="mt-1 max-w-[52ch] font-bk-body text-[15px] leading-[1.8] text-bk-ink-soft">
        {subheading}
      </p>
    )}
  </div>
);

const RailCategoryHead: NonNullable<LookGrid["CategoryHead"]> = ({ ctx, count }) => {
  const locale = ctx.runtime.locale;
  const category = ctx.category;
  if (!category) return null;
  return (
    <div className={cn("mb-7 pt-2 lg:mb-12 lg:pt-8", readsRtl(locale) ? "[direction:rtl] text-right" : "text-left")}>
      <StoreLink
        href="/products"
        className="inline-flex min-h-11 items-center font-bk-body text-sm text-bk-ink-soft underline decoration-bk-primary/30 underline-offset-8 hover:decoration-bk-primary"
      >
        {railString("all_pieces", locale)}
      </StoreLink>
      <h1 className="text-balance font-bk-display text-[42px] leading-[1.55] text-bk-ink lg:text-[72px] lg:leading-[1.4]">{category.name}</h1>
      {(category.description || count === 0) && (
        <p className="mt-1 max-w-[52ch] font-bk-body text-[15px] leading-[1.8] text-bk-ink-soft">
          {category.description || chromeString("category_empty", locale)}
        </p>
      )}
    </div>
  );
};

export const railGrid: LookGrid = {
  Card: RailCard,
  gridClassName: "grid grid-cols-2 items-start gap-x-4 gap-y-11 sm:gap-x-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-10 lg:gap-y-16",
  boxClassName: "mx-auto max-w-[var(--look-room,80rem)]",
  Heading: RailHeading,
  CategoryHead: RailCategoryHead,
};
