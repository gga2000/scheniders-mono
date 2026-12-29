// Night desk's product wall: photos edge to edge with no frames, the name and
// price rising out of the dark at their foot. Every seventh photo takes the
// whole row. A photo comes up from the dark as it scrolls in.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPrice, formatPriceParts, formatPercent } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { readingTextClass } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { AddButton } from "../add.lazy";
import { cardFacts, flow, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords } from "../kit";
import { isCutOut, PhotoLink, Pic } from "../pic";
import { Paint } from "../paint";
import { NIGHT_PARTS } from "./css";

function NightCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const price = formatPriceParts(product.price, locale);
  const wide = index % 7 === 0;
  // The odd one out on a phone takes the row.
  const odd = index % 7 % 2 === 1;
  return (
    <article className={cn("group relative overflow-hidden bg-bk-surface-alt", wide ? "col-span-2 aspect-[10/9] lg:row-span-2 lg:aspect-auto lg:min-h-[440px]" : "aspect-[3/4] lg:aspect-[4/5]", odd && "max-lg:last:col-span-2 max-lg:last:aspect-[10/9]")}>
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      <div className={cn("absolute inset-0", index > 1 && "nd-lit")}>
        <Pic
          src={product.image_url}
          alt=""
          mode="fill"
          priority={priority}
          sizes={wide ? "(max-width:1024px) 100vw, 50vw" : "(max-width:1024px) 50vw, 25vw"}
          className={cn("object-[50%_30%] transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none", f.soldOut && "opacity-40 grayscale")}
        />
        <CardClip product={product} locale={locale} />
      </div>
      <div className={cn(isCutOut(product.image_url) ? "nd-shade" : "nd-shade-own", "absolute inset-0")} aria-hidden="true" />
      <PhotoLink href={f.href} />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5 lg:p-6">
        <div className="min-w-0">
          <h3 className={cn("line-clamp-2 font-bk-body text-[14px] font-medium leading-[1.5] text-bk-ink", wide && "font-bk-display text-[30px] font-bold leading-[1.2] lg:text-[52px]", readingTextClass(locale))}>
            <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
              {f.name}
            </StoreLink>
          </h3>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-bk-display text-bk-ink">
            <span className={cn("whitespace-nowrap text-[20px] font-semibold tabular-nums", wide && "text-[24px] lg:text-[32px]")}>
              <bdi>{price.amount}</bdi> <span className="font-bk-body text-[11px] font-normal text-bk-ink-soft">{price.currency}</span>
            </span>
            {f.off !== null && (
              <span className="font-bk-body text-[12px] tabular-nums text-bk-ink-soft">
                <s>
                  <bdi>{formatPrice(product.compare_at_price ?? 0, locale)}</bdi>
                </s>{" "}
                <bdi className="font-bold text-bk-primary-text">{formatPercent(f.off, locale)}</bdi>
              </span>
            )}
          </p>
          {(f.soldOut || f.low) && (
            <p className="font-bk-body text-[12px] font-bold text-bk-primary-text">{f.soldOut ? t2String("sold_out", locale) : t2String("left", locale, { n: f.left })}</p>
          )}
        </div>
        {!f.soldOut && !f.needsChoice && (
          <span className="relative z-10">
            <AddButton
              item={toAddItem(product)}
              locale={locale}
              className="h-11 w-11 border border-bk-ink/60 bg-bk-surface/30 text-bk-ink backdrop-blur-sm hover:border-bk-primary hover:bg-bk-primary hover:text-bk-on-primary"
              stepperClassName={cn("h-11 bg-bk-primary text-bk-on-primary", !wide && "h-[104px] flex-col-reverse [&>button]:min-h-0 [&>button]:w-11")}
            />
          </span>
        )}
      </div>
    </article>
  );
}

export const nightGrid: LookGrid = {
  Card: NightCard,
  gridClassName: "-mx-4 grid grid-flow-dense grid-cols-2 gap-[3px] lg:mx-0 lg:grid-cols-4",
  boxClassName: WIDE_BOX,
  moreClassName: "w-full justify-between font-bk-display lg:w-auto lg:min-w-[420px] min-h-16 border-b-2 border-bk-primary-text px-1 text-[24px] font-bold text-bk-ink lg:text-[32px]",
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn("mb-6 mt-10 flex gap-4 px-5 lg:mb-10 lg:mt-20 lg:px-0", flow(locale))}>
      <span aria-hidden="true" className="nd-beam nd-grow w-[3px] shrink-0 rounded-full" />
      <div>
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[42px] font-bold leading-[1.2] text-bk-ink lg:text-[72px]">
            {heading}
          </h2>
        )}
        {subheading && (
          <p data-i18n-field="subheading_i18n" className="font-bk-body text-[15px] text-bk-ink-soft lg:text-lg">
            {subheading}
          </p>
        )}
      </div>
    </div>
  ),
  CategoryHead: ({ ctx }) => {
    const { locale } = ctx.runtime;
    const lead = ctx.category?.banner_url || ctx.category?.image_url || ctx.products[0]?.image_url;
    return (
      <div className={cn("relative mb-6 flex h-[46svh] min-h-72 items-end overflow-hidden", flow(locale))}>
        <Paint look="nightdesk" css={NIGHT_PARTS} />
        <Pic src={lead} alt="" mode="fill" priority sizes="100vw" className="nd-on" />
        <div className={cn(isCutOut(lead) ? "nd-shade" : "nd-shade-own", "absolute inset-0")} aria-hidden="true" />
        <div className={cn("relative w-full p-5 lg:p-10", TITLE_BOX)}>
          <h1 className="font-bk-display text-[44px] font-bold leading-[1.15] text-bk-ink lg:text-[104px]" style={wholeWords(ctx.category?.name ?? "", "clamp(56px,8.4vw,120px)")}>
            {ctx.category?.name}
          </h1>
          {ctx.category?.description && <p className="mt-1 max-w-prose font-bk-body text-[15px] leading-relaxed text-bk-ink-soft">{ctx.category.description}</p>}
        </div>
      </div>
    );
  },
};
