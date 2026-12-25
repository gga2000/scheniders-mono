// Livery's shelf: wide painted panels between pairs of tall ones, each a
// soft colour with the photo large on it, the price on a number plate, and
// two racing stripes running off the wide panels.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPrice, formatPercent } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { readingTextClass } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { AddButton } from "../add.lazy";
import { cardFacts, flow, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords } from "../kit";
import { Paint } from "../paint";
import { isCutOut, PhotoLink, Pic } from "../pic";
import { FitsMyCar } from "./car-badge.lazy";
import { LIVERY_PARTS } from "./css";
import { carFitLine } from "./fits";
import { PricePlate } from "./plate";

function LiveryCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const lead = index % 8 === 0;
  const wide = lead || index % 8 === 5;
  const own = !isCutOut(product.image_url);
  const cars = carFitLine(product);
  // The odd one out on a phone takes the row.
  const odd = !wide && [1, 3, 6].includes(index % 8);
  const add = !f.soldOut && !f.needsChoice && (
    <AddButton
      item={toAddItem(product)}
      locale={locale}
      label={wide}
      className={cn("rounded-[14px] bg-bk-primary font-bk-body font-bold text-bk-on-primary", wide ? "h-14 px-7 text-[17px]" : "h-11 w-11")}
      stepperClassName={cn("rounded-[14px] bg-bk-primary text-bk-on-primary", wide ? "h-14 min-w-[132px]" : "h-11")}
    />
  );
  return (
    <article className={cn("group relative flex flex-col overflow-hidden rounded-[26px] bg-bk-surface-alt", wide && "col-span-2", odd && "max-lg:last:col-span-2", lead && "lg:row-span-2 lg:min-h-[520px]")}>
      <Paint look="livery" css={LIVERY_PARTS} />
      {wide && <span aria-hidden="true" className="lv-stripes absolute -inset-y-1/4 end-[4%] w-[15%]" />}
      <div className={cn("relative", own && "overflow-hidden", wide && own && "rounded-[20px]", wide ? cn("mb-4 me-[27%] ms-4 mt-5 aspect-square lg:mb-4 lg:me-[24%] lg:ms-6 lg:mt-6 lg:aspect-auto lg:flex-1", own ? "lg:min-h-[360px]" : "lg:min-h-72") : cn("mb-3 aspect-[6/5] lg:aspect-auto lg:flex-1", odd && "max-lg:group-last:aspect-[3/2]", own ? "lg:mb-5 lg:min-h-[260px]" : "mx-2 mt-11 lg:m-7 lg:mt-14 lg:min-h-[190px]"))}>
        <Pic
          src={product.image_url}
          alt=""
          priority={priority}
          sizes={wide ? "(max-width:1024px) 90vw, 45vw" : "(max-width:1024px) 45vw, 22vw"}
          className={cn("transition-transform duration-500 motion-reduce:transition-none", own ? "group-hover:scale-105" : "group-hover:-translate-x-2", index > 1 && !own && "lv-pass", f.soldOut && "opacity-40 grayscale")}
        />
        <CardClip product={product} locale={locale} />
        <PhotoLink href={f.href} />
        {cars && (
          <FitsMyCar
            cars={cars}
            locale={locale}
            className="pointer-events-none absolute bottom-2 start-2 inline-flex items-center gap-1 rounded-lg bg-bk-success px-2 py-1 font-bk-body text-[12px] font-bold text-[color:var(--bk-ink-on-success)] lg:bottom-3 lg:start-3 lg:px-3 lg:py-1.5 lg:text-[14px]"
          />
        )}
      </div>
      {!wide && add && <span className="absolute start-2.5 top-2.5 z-10">{add}</span>}
      <div className={cn("relative mt-auto p-4 pt-0", wide && "p-5 pt-0 lg:p-10 lg:pt-0")}>
        <h3 className={cn("line-clamp-2 font-bk-display text-[17px] font-bold leading-[1.35] text-bk-ink lg:text-[21px]", wide && "text-[34px] font-black leading-[1.15] lg:text-[36px]", lead && "lg:text-[60px]", readingTextClass(locale))}>
          <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
            {f.name}
          </StoreLink>
        </h3>
        {f.off !== null && (
          <p className={cn("mt-1 font-bk-body text-[13px] tabular-nums text-bk-ink-soft", readingTextClass(locale))}>
            <s>
              <bdi>{formatPrice(product.compare_at_price ?? 0, locale)}</bdi>
            </s>{" "}
            <bdi className="font-bold text-bk-ink">{formatPercent(f.off, locale)}</bdi>
          </p>
        )}
        {(f.soldOut || f.low) && <p className="mt-1 font-bk-body text-[13px] font-bold text-bk-ink">{f.soldOut ? t2String("sold_out", locale) : t2String("left", locale, { n: f.left })}</p>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <PricePlate price={product.price} locale={locale} big={wide} />
          {wide && add && <span className="relative z-10">{add}</span>}
        </div>
      </div>
    </article>
  );
}

export const liveryGrid: LookGrid = {
  Card: LiveryCard,
  gridClassName: "-mx-1.5 grid grid-flow-dense grid-cols-2 gap-2.5 lg:mx-0 lg:grid-cols-4 lg:gap-4",
  boxClassName: WIDE_BOX,
  moreClassName: "w-full justify-between font-bk-display lg:w-auto lg:min-w-[420px] min-h-[68px] rounded-[20px] bg-bk-primary px-6 text-[21px] font-black text-bk-on-primary lg:min-h-20",
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn("mb-6 mt-10 lg:mb-10 lg:mt-20", TITLE_BOX, flow(locale))}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[clamp(44px,12vw,110px)] font-black leading-[1.08] text-bk-ink" style={wholeWords(heading, "clamp(48px,14.5vw,128px)")}>
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="mt-2 font-bk-body text-[16px] text-bk-ink">
          {subheading}
        </p>
      )}
    </div>
  ),
  CategoryHead: ({ ctx }) => {
    const { locale } = ctx.runtime;
    return (
      <div className={cn("relative mb-6 overflow-hidden px-4 pb-6 pt-12 lg:px-10 lg:pb-10 lg:pt-20", flow(locale))}>
        <Paint look="livery" css={LIVERY_PARTS} />
        <span aria-hidden="true" className="lv-stripes lv-in absolute -inset-y-1/2 end-[14%] w-[88px] [--from:-300%] lg:w-[190px]" />
        <div className={cn("relative", TITLE_BOX)}>
          <h1 className="font-bk-display text-[clamp(44px,13vw,120px)] font-black leading-[1.08] text-bk-ink" style={wholeWords(ctx.category?.name ?? "", "clamp(64px,20vw,200px)")}>
            {ctx.category?.name}
          </h1>
        </div>
        {ctx.category?.description && <p className="relative mt-3 max-w-prose font-bk-body text-[16px] leading-relaxed text-bk-ink">{ctx.category.description}</p>}
      </div>
    );
  },
};
