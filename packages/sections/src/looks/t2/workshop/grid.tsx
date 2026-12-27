// Workshop's wall: the tools hang on the pegboard with no boxes round them,
// each from its own hook, with a card tag tied under it.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPrice, formatPriceParts, formatPercent } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { AddButton } from "../add.lazy";
import { cardFacts, flow, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords } from "../kit";
import { LiftFilter, PhotoLink } from "../pic";
import { Paint } from "../paint";
import { wallSizes } from "../wall";
import { WORKSHOP_PARTS } from "./css";
import { Hung } from "./hung";

function WorkshopCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const price = formatPriceParts(product.price, locale);
  return (
    <article className="group relative flex flex-col px-2 pt-4 lg:px-5 lg:pt-8">
      <Paint look="workshop" css={WORKSHOP_PARTS} />
      {index === 0 && <LiftFilter />}
      <span aria-hidden="true" className="ws-hook mx-auto block" />
      <div className="relative -mt-2.5 aspect-square">
        <div className="ws-nudge absolute inset-0">
          <Hung src={product.image_url} name={f.name} priority={priority} sizes={wallSizes("(max-width:1024px) 48vw, 24vw")} className={cn(f.soldOut && "opacity-40 grayscale")}>
            <CardClip product={product} locale={locale} />
          </Hung>
        </div>
        <PhotoLink href={f.href} />
      </div>
      <div className={cn("ws-tag relative -mt-1 flex flex-1 flex-col px-3.5 pb-3.5 pt-7 text-center lg:px-5 lg:pb-5")}>
        <h3 className="line-clamp-2 font-bk-body text-[15px] font-bold leading-[1.6] text-bk-ink lg:text-[17px]">
          <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
            {f.name}
          </StoreLink>
        </h3>
        <p className="mt-0.5 whitespace-nowrap font-bk-display text-[21px] font-black leading-[1.7] text-bk-ink lg:text-[28px]">
          <bdi>{price.amount}</bdi> <span className="font-bk-body text-[11px] font-medium">{price.currency}</span>
        </p>
        {f.off !== null && (
          <p className="font-bk-body text-[12.5px] tabular-nums text-bk-ink-soft">
            <s>
              <bdi>{formatPrice(product.compare_at_price ?? 0, locale)}</bdi>
            </s>{" "}
            <bdi className="bg-bk-primary px-1 font-bold text-bk-on-primary">{formatPercent(f.off, locale)}</bdi>
          </p>
        )}
        {(f.soldOut || f.low) && <p className="font-bk-body text-[13px] font-bold text-bk-ink">{f.soldOut ? t2String("sold_out", locale) : t2String("left", locale, { n: f.left })}</p>}
        <span className="relative z-10 mt-auto pt-2.5">
          {f.soldOut || f.needsChoice ? (
            <StoreLink href={f.href} tabIndex={-1} className="flex h-12 items-center justify-center border-2 border-bk-ink font-bk-body text-[15px] font-bold text-bk-ink">
              {t2String(f.soldOut ? "open" : "options", locale)}
            </StoreLink>
          ) : (
            <AddButton
              item={toAddItem(product)}
              locale={locale}
              label
              className="flex h-12 w-full bg-bk-primary font-bk-body text-[15px] font-bold text-bk-on-primary hover:bg-bk-ink hover:text-bk-primary-on-ink"
              stepperClassName="flex h-12 w-full bg-bk-ink text-bk-primary-on-ink"
            />
          )}
        </span>
      </div>
    </article>
  );
}

export const workshopGrid: LookGrid = {
  Card: WorkshopCard,
  gridClassName: "ws-wall ws-board -mx-4 grid grid-cols-2 gap-y-4 px-1.5 pb-10 pt-2 lg:mx-0 lg:grid-cols-[repeat(24,minmax(0,1fr))] lg:gap-y-8 lg:px-4 lg:pb-14 lg:pt-6",
  boxClassName: WIDE_BOX,
  moreClassName: "w-full justify-between font-bk-display lg:w-auto lg:min-w-[420px] min-h-[68px] bg-bk-ink px-6 text-[21px] font-black text-bk-primary-on-ink lg:min-h-20",
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn("mb-5 mt-12 lg:mb-8 lg:mt-20", flow(locale))}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[36px] font-black leading-[1.55] text-bk-ink lg:text-[64px]">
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
  CategoryHead: ({ ctx, count }) => {
    const { locale } = ctx.runtime;
    return (
      <div className={cn("-mx-4 mb-6 bg-bk-primary text-bk-on-primary lg:mx-0", flow(locale))}>
        <Paint look="workshop" css={WORKSHOP_PARTS} />
        <div className="flex items-end justify-between gap-4 px-4 py-6 lg:px-10 lg:py-10">
        <div className={cn("min-w-0 flex-1", TITLE_BOX)}>
          <h1 className="font-bk-display text-[clamp(38px,11vw,110px)] font-black leading-[1.45]" style={wholeWords(ctx.category?.name ?? "", "clamp(44px,14vw,130px)")}>
            {ctx.category?.name}
          </h1>
          {ctx.category?.description && <p className="max-w-prose font-bk-body text-[16px] leading-relaxed">{ctx.category.description}</p>}
        </div>
        <bdi className="pb-3 font-bk-display text-[28px] font-black lg:text-[56px]">{count}</bdi>
        </div>
        <div aria-hidden="true" className="ws-hazard h-5 lg:h-8" />
      </div>
    );
  },
};
