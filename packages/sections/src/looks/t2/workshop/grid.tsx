// Workshop's wall: the tools hang on the pegboard with no boxes round them,
// each from its own hook, with a card tag tied under it. The tag's lower corner
// is the button.

import type { CSSProperties } from "react";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPriceParts, formatPercent } from "../../../helpers/format";
import { nameWidth } from "../../../helpers/name-width";
import { readingTextClass, readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { AddButton } from "../add.lazy";
import { T2Icon } from "../icons";
import { cardFacts, flow, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords, WORDS_EDGE } from "../kit";
import { isCutOut, OWN_BOX, PhotoLink } from "../pic";
import { Paint } from "../paint";
import { wallSizes } from "../wall";
import { WORKSHOP_PARTS } from "./css";
import { Holds, Hung } from "./hung";
import { heldTool } from "./tools";

/** The tag's corner to buy with: a sign alone, and its word too on the tag of a tool that hangs alone (css.ts). */
const PUT = "font-bk-display text-[17px] font-black [&>span]:hidden [&>svg]:h-5 [&>svg]:w-5";

function WorkshopCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const price = formatPriceParts(product.price, locale);
  const place = heldTool(product.image_url)?.place;
  return (
    <article className={cn("group relative flex flex-col px-2 pt-4 lg:px-5 lg:pt-8", readsRtl(locale) ? "[--way:-1]" : "[--way:1]", flow(locale))}>
      <Paint look="workshop" css={WORKSHOP_PARTS} />
      <div className={cn("ws-hung relative mt-1.5", isCutOut(product.image_url) ? "aspect-square" : OWN_BOX)}>
        {place && <span aria-hidden="true" className="ws-spot" style={{ "--shape": `url(${place})` } as CSSProperties} />}
        <div className="absolute inset-0">
          <Hung src={product.image_url} name={f.name} priority={priority} sizes={wallSizes("(max-width:1024px) 48vw, 24vw")} className={cn(f.soldOut && "opacity-40 grayscale")}>
            <CardClip product={product} locale={locale} />
          </Hung>
        </div>
        <Holds src={product.image_url} />
        <PhotoLink href={f.href} />
      </div>
      <div className="ws-tag relative -mt-1 flex flex-1 flex-col pt-[26px] text-bk-ink">
        <h3 className={cn("line-clamp-2 text-balance px-3 font-bk-body text-[15px] font-bold leading-[1.6] lg:px-5 lg:text-[18px]", readingTextClass(locale))}>
          <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
            {f.name}
          </StoreLink>
        </h3>
        {(f.soldOut || f.low) && <p className="px-3 font-bk-body text-[13px] font-bold lg:px-5">{f.soldOut ? t2String("sold_out", locale) : t2String("left", locale, { n: f.left })}</p>}
        {/* It lies over the name's link: only the button takes a tap of its own. */}
        <div className="ws-buy pointer-events-none relative mt-auto flex items-end pt-1.5">
          <div className="ws-cost min-w-0 flex-1 pb-1.5 ps-3 [container-type:inline-size] lg:pb-2.5 lg:ps-5">
            {f.off !== null && (
              <p className="whitespace-nowrap font-bk-body text-[12px] leading-[1.5] text-bk-ink-soft [unicode-bidi:isolate] lg:text-[13px]">
                <bdi className="bg-bk-primary px-1 font-bold text-bk-on-primary">{formatPercent(f.off, locale)}</bdi>{" "}
                <s>
                  <bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi>
                </s>
              </p>
            )}
            <p className="ws-price whitespace-nowrap font-bk-display text-[20px] font-black leading-[1.6]" style={{ "--ems": (nameWidth(price.amount) * 1.2).toFixed(2), "--unit": nameWidth(price.currency) } as CSSProperties}>
              <bdi>{price.amount}</bdi> <span className="font-bk-body text-[11px] font-medium">{price.currency}</span>
            </p>
          </div>
          {!f.soldOut && (
            <div className={cn("ws-put z-10 shrink-0", !f.needsChoice && "pointer-events-auto")}>
              {f.needsChoice ? (
                <span aria-hidden="true" className={cn(PUT, "inline-flex items-center justify-center gap-1.5 bg-bk-ink text-bk-primary-on-ink")}>
                  <span>{t2String("options", locale)}</span>
                  <T2Icon name={locale === "en" ? "forward" : "back"} />
                </span>
              ) : (
                <AddButton item={toAddItem(product)} locale={locale} label folds className={cn(PUT, "bg-bk-primary text-bk-on-primary hover:bg-bk-ink hover:text-bk-primary-on-ink")} stepperClassName="ws-step bg-bk-ink text-bk-primary-on-ink" />
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export const workshopGrid: LookGrid = {
  Card: WorkshopCard,
  gridClassName: "ws-wall ws-board -mx-4 grid grid-cols-2 gap-y-4 px-2 pb-10 pt-2 lg:mx-0 lg:grid-cols-[repeat(24,minmax(0,1fr))] lg:gap-y-8 lg:px-4 lg:pb-14 lg:pt-6",
  boxClassName: WIDE_BOX,
  moreClassName: "w-full justify-between font-bk-display lg:w-auto lg:min-w-[420px] min-h-[68px] bg-bk-ink px-6 text-[21px] font-black text-bk-primary-on-ink lg:min-h-20",
  moreNeedsMore: true,
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn("mb-5 mt-12 lg:mb-8 lg:mt-20", WORDS_EDGE, flow(locale))}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[36px] font-black leading-[1.55] text-bk-ink lg:text-[64px]">
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="text-balance font-bk-body text-[16px] text-bk-ink-soft">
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
        <div className="flex items-end justify-between gap-4 px-4 py-6 lg:px-6 lg:py-10">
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
