// Enamel's product wall: open cupboards. Every product stands on its shelf,
// and its price hangs from the shelf's edge on a small plate.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPrice, formatPriceParts, formatPercent } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { AddButton } from "../add.lazy";
import { cardFacts, flow, t2String, toAddItem, WIDE_BOX } from "../kit";
import { isCutOut, Pic } from "../pic";
import { Paint } from "../paint";
import { wallSizes } from "../wall";
import { ENAMEL_PARTS } from "./css";

function EnamelCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const price = formatPriceParts(product.price, locale);
  const own = !isCutOut(product.image_url);
  return (
    <article className="group relative flex flex-col bg-bk-surface shadow-[0_0_0_1px_color-mix(in_srgb,var(--bk-ink)_15%,transparent)]">
      <Paint look="enamel" css={ENAMEL_PARTS} />
      <div className={cn("en-inside relative aspect-square", own ? "overflow-hidden bg-bk-surface-alt" : "mx-4 mt-6 lg:mx-10 lg:mt-10")}>
        <Pic
          src={product.image_url}
          alt=""
          priority={priority}
          name={f.name}
          sizes={wallSizes("(max-width:1024px) 48vw, 24vw")}
          className={cn("en-stand object-bottom transition-transform duration-300 motion-reduce:transition-none", own ? "group-hover:scale-105" : "group-hover:-translate-y-1", f.soldOut && "opacity-45 grayscale")}
        />
        <CardClip product={product} locale={locale} />
      </div>
      <div className="h-3 bg-bk-surface-alt shadow-[0_5px_7px_-2px_rgb(0_0_0/0.22)]" aria-hidden="true" />
      <p className="en-plate relative z-[1] mx-auto -mt-1.5 whitespace-nowrap px-5 py-2 font-bk-display text-[19px] font-bold leading-[1.35] tabular-nums text-bk-primary-text lg:px-7 lg:text-[26px]">
        <bdi>{price.amount}</bdi> <span className="font-bk-body text-[11px] font-medium">{price.currency}</span>
      </p>
      <div className="flex flex-1 flex-col items-center px-3 pb-5 pt-2.5 text-center">
        {f.off !== null && (
          <p className="font-bk-body text-[12.5px] tabular-nums text-bk-ink-soft">
            <s>
              <bdi>{formatPrice(product.compare_at_price ?? 0, locale)}</bdi>
            </s>{" "}
            <bdi className="font-bold text-bk-primary-text">{formatPercent(f.off, locale)}</bdi>
          </p>
        )}
        <h3 className="line-clamp-2 font-bk-body text-[15px] font-semibold leading-[1.6] text-bk-ink lg:text-[17px]">
          <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
            {f.name}
          </StoreLink>
        </h3>
        {(f.soldOut || f.low) && (
          <p className="font-bk-body text-[12.5px] font-bold text-bk-primary-text">{f.soldOut ? t2String("sold_out", locale) : t2String("left", locale, { n: f.left })}</p>
        )}
        <span className="relative z-10 mt-auto pt-3">
          {f.soldOut || f.needsChoice ? (
            <StoreLink href={f.href} tabIndex={-1} className="inline-flex h-11 items-center rounded-full bg-bk-surface-alt px-6 font-bk-body text-[14px] font-bold text-bk-ink">
              {t2String(f.soldOut ? "open" : "options", locale)}
            </StoreLink>
          ) : (
            <AddButton
              item={toAddItem(product)}
              locale={locale}
              label
              className="h-11 rounded-full bg-bk-surface-alt px-6 font-bk-body text-[14px] font-bold text-bk-ink hover:bg-bk-primary hover:text-bk-on-primary"
              stepperClassName="h-11 min-w-[116px] rounded-full bg-bk-primary text-bk-on-primary"
            />
          )}
        </span>
      </div>
    </article>
  );
}

export const enamelGrid: LookGrid = {
  Card: EnamelCard,
  gridClassName: "en-cupboards -mx-4 grid grid-cols-2 gap-px lg:mx-0 lg:grid-cols-[repeat(24,minmax(0,1fr))]",
  boxClassName: WIDE_BOX,
  moreClassName: "en-plate min-h-16 px-10 font-bk-display text-[22px] font-bold text-bk-primary-text",
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn(flow(locale), "mb-7 mt-10 px-5 text-center lg:mb-12 lg:mt-20")}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[40px] font-bold leading-[1.4] text-bk-primary-text lg:text-[68px]">
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="font-bk-body text-[16px] text-bk-ink-soft">
          {subheading}
        </p>
      )}
    </div>
  ),
  CategoryHead: ({ ctx }) => {
    const { locale } = ctx.runtime;
    return (
      <div className={cn(flow(locale), "-mx-4 mb-6 overflow-hidden text-center lg:mx-0")}>
        <Paint look="enamel" css={ENAMEL_PARTS} />
        <div className="en-wall px-5 pb-12 pt-14 [--tile:48px] lg:pb-20 lg:pt-20 lg:[--tile:72px]">
        <h1 className="en-plate en-swing mx-auto w-fit max-w-full px-12 py-3 font-bk-display text-[40px] font-bold leading-[1.5] text-bk-primary-text lg:px-20 lg:text-[80px]">{ctx.category?.name}</h1>
        {ctx.category?.description && <p className="mx-auto mt-5 max-w-prose font-bk-body text-[16px] leading-relaxed text-bk-ink">{ctx.category.description}</p>}
        </div>
        <div className="en-floor h-[44px] border-t-[3px] border-bk-primary" aria-hidden="true" />
      </div>
    );
  },
};
