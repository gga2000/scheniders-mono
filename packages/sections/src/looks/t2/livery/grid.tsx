// Livery's shelf: soft panels with the photo large on them and the price on a
// number plate. A panel is drawn once here, small; the wall makes the large
// ones by the place they stand in (LIVERY_WALL). The racing stripes stay on
// the shop's sign and the opening: on every second panel they only took the
// photo's room.

import type { CSSProperties } from "react";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPriceParts, formatPercent } from "../../../helpers/format";
import { nameWidth } from "../../../helpers/name-width";
import { StoreLink } from "../../../helpers/store-context";
import { readingTextClass } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { AddButton } from "../add.lazy";
import { T2Icon } from "../icons";
import { cardFacts, fillsBox, flow, markRoom, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords, WORDS_EDGE } from "../kit";
import { Paint } from "../paint";
import { isCutOut, OWN_BOX, PhotoLink, Pic } from "../pic";
import { FitsMyCar } from "./car-badge.lazy";
import { wallSizes } from "../wall";
import { LIVERY_PARTS, LIVERY_WALL } from "./css";
import { carFitLine } from "./fits";
import { PricePlate } from "./plate";
import { RoadSign } from "./road-sign";
import { CarShelf } from "./shelf.lazy";

/** A square on a small panel; the wall opens it with its word on a large one. */
const ADD = "lv-add inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-[14px] font-bk-body font-bold [&>span]:hidden";

function LiveryCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const own = !isCutOut(product.image_url);
  const cars = carFitLine(product);
  const wide = LIVERY_WALL.phone.some((p) => !p.left && index % LIVERY_WALL.group === p.at - 1);
  const sizes = wallSizes(wide ? "(max-width:1024px) 95vw, 36vw" : "(max-width:1024px) 46vw, 23vw");
  const faded = f.soldOut && "opacity-40 grayscale";
  const clip = <CardClip product={product} locale={locale} />;
  return (
    <article data-own={own || undefined} className={cn("group relative isolate flex flex-col overflow-hidden rounded-[26px] bg-bk-surface-alt [container-type:inline-size]", flow(locale))}>
      <Paint look="livery" css={LIVERY_PARTS} />
      <div className={cn("lv-photo relative mb-3 lg:mb-4", own ? cn(OWN_BOX, "overflow-hidden") : "mx-3 mt-[54px] aspect-[6/5] lg:mx-8 lg:mt-14 lg:aspect-[4/3]")}>
        {own && product.image_url ? (
          <WholePhoto src={product.image_url} alt="" priority={priority} sizes={sizes} crop={0.12} className={cn(faded)}>
            {clip}
          </WholePhoto>
        ) : (
          <>
            <Pic src={product.image_url} alt="" priority={priority} name={f.name} sizes={sizes} className={cn("lv-drives transition-transform duration-500 group-hover:-translate-x-2 motion-reduce:transition-none", faded)} />
            {clip}
          </>
        )}
        <PhotoLink href={f.href} />
      </div>
      {/* On the add button's line, at the panel's other end: never over the product. */}
      {cars && <FitsMyCar cars={cars} locale={locale} className="pointer-events-none absolute end-2.5 top-[18px] z-10" />}
      <div className="lv-words flex flex-1 flex-col p-4 pt-0">
        <h3 data-long={f.long || undefined} className={cn("lv-name -mb-[.085em] line-clamp-2 text-balance pb-[.085em] font-bk-display text-[17px] font-bold leading-[max(1.35,var(--t2-lines,0))] text-bk-ink lg:text-[21px]", readingTextClass(locale))}>
          {/* The whole panel opens the product. */}
          <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
            {f.name}
          </StoreLink>
        </h3>
        {f.off !== null && (
          <p className="mt-1 font-bk-body text-[13px] tabular-nums text-bk-ink-soft [unicode-bidi:isolate]">
            <s>
              <bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi>
            </s>{" "}
            <bdi className="font-bold text-bk-ink">{formatPercent(f.off, locale)}</bdi>
          </p>
        )}
        {(f.soldOut || f.low) && <p className="mt-1 font-bk-body text-[13px] font-bold text-bk-ink">{f.soldOut ? t2String("sold_out", locale) : t2String("left", locale, { n: f.left })}</p>}
        <div className="lv-foot mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-3 pt-3">
          <PricePlate price={product.price} locale={locale} />
          {!f.soldOut && (
            // On a small panel it stands in the photo's corner.
            <span className={cn("lv-put absolute start-2.5 top-2.5 z-10", f.needsChoice && "pointer-events-none")}>
              {f.needsChoice ? (
                <span aria-hidden="true" className={cn(ADD, "bg-bk-ink text-bk-surface-alt")}>
                  <span>{t2String("options", locale)}</span>
                  <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4" />
                </span>
              ) : (
                <AddButton
                  item={toAddItem(product)}
                  locale={locale}
                  label
                  folds
                  className={cn(ADD, "bg-bk-primary text-bk-on-primary")}
                  stepperClassName="lv-step h-11 rounded-[14px] bg-bk-primary text-bk-on-primary"
                />
              )}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export const liveryGrid: LookGrid = {
  Card: LiveryCard,
  gridClassName: "lv-wall grid grid-flow-dense grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4",
  boxClassName: WIDE_BOX,
  moreClassName: "w-full justify-between font-bk-display lg:w-auto lg:min-w-[420px] min-h-[68px] rounded-[20px] bg-bk-primary px-6 text-[21px] font-black text-bk-on-primary lg:min-h-20",
  moreNeedsMore: true,
  // What fits the shopper's car goes up under the plate they wrote it on, or first.
  Shelf: ({ products, cards, className }) => <CarShelf ids={products.map((p) => p.id)} cards={cards} className={className} />,
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn("lv-head mb-6 mt-10 lg:mb-10 lg:mt-20", WORDS_EDGE, TITLE_BOX, flow(locale))}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className={cn("text-balance font-bk-display text-[clamp(44px,12vw,110px)] font-black leading-[max(1.08,var(--t2-lead,0))] text-bk-ink", markRoom(locale))} style={wholeWords(heading, "clamp(48px,14.5vw,128px)")}>
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="mt-2 text-balance font-bk-body text-[16px] text-bk-ink">
          {subheading}
        </p>
      )}
    </div>
  ),
  CategoryHead: ({ ctx }) => {
    const { locale } = ctx.runtime;
    const name = ctx.category?.name ?? "";
    return (
      <div className={cn("lv-gantry mb-7 lg:mb-12", flow(locale))} style={{ "--ems": nameWidth(name) } as CSSProperties}>
        <Paint look="livery" css={LIVERY_PARTS} />
        {/* You are here: this exit of the sign on the home page, and its arrow points down to the shelf. */}
        <RoadSign className="lv-hangs" inside="flex items-center gap-4 pb-3 pe-4 ps-5 pt-4 lg:gap-12 lg:px-12 lg:pb-7 lg:pt-8">
          <div className={cn("min-w-0 flex-1", TITLE_BOX)}>
            <h1 className="text-balance pb-[.14em] font-bk-display font-black leading-[var(--lead)]" style={fillsBox(name, locale, 1.2, 1.28)}>
              {name}
            </h1>
          </div>
          <T2Icon name="down" className="lv-points h-[52px] w-[52px] shrink-0 [stroke-linecap:butt] [stroke-width:3] lg:h-24 lg:w-24" />
        </RoadSign>
        {ctx.category?.description && <p className={cn("mt-5 max-w-prose font-bk-body text-[16px] leading-relaxed text-bk-ink", WORDS_EDGE)}>{ctx.category.description}</p>}
      </div>
    );
  },
};
