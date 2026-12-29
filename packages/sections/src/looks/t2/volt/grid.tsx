// Volt's product tiles. The photo melts into a white tile, the price is the
// biggest thing on it, and every fifth product takes the full row on a phone
// so a long list keeps a beat.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPriceParts, formatCount, formatPercent } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { readingTextClass } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { AddButton } from "../add.lazy";
import { T2Icon } from "../icons";
import { cardFacts, flow, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords } from "../kit";
import { isCutOut, PhotoLink, Pic } from "../pic";
import { Paint } from "../paint";
import { VOLT_PARTS } from "./css";

function VoltCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const price = formatPriceParts(product.price, locale);
  const wide = index % 5 === 0;
  const own = !isCutOut(product.image_url);
  // Beside the price on a wide tile. On a small one, or on a shop's own photo,
  // it stands on the photo's corner, so an open counter never squeezes the price.
  const onPhoto = !wide || own;
  const action = f.soldOut ? null : f.needsChoice ? (
    <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-bk-ink text-bk-surface">
      <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4" />
    </span>
  ) : (
    <span className="relative z-10">
      <AddButton
        item={toAddItem(product)}
        locale={locale}
        className="h-11 w-11 rounded-full bg-bk-primary text-bk-on-primary"
        stepperClassName="h-11 rounded-full bg-bk-ink text-bk-surface [&>button]:w-10"
      />
    </span>
  );
  return (
    <article
      className={cn(
        "volt-rise group relative flex flex-col overflow-hidden rounded-[24px] bg-bk-surface-alt",
        // With fewer than four tiles left to sit beside it, a wide tile takes one
        // row, so the last row has no hole.
        wide && "col-span-2 min-h-[248px] lg:row-span-2 lg:min-h-[480px] lg:[&:nth-last-child(-n+4)]:row-span-1 lg:[&:nth-last-child(-n+4)]:min-h-[420px] lg:last:col-span-4 lg:last:flex-row-reverse",
        // The odd one out on a phone takes the row.
        index % 5 % 2 === 1 && "max-lg:last:col-span-2",
      )}
    >
      <Paint look="volt" css={VOLT_PARTS} />
      <div className={cn("relative", wide ? "absolute inset-y-0 end-0 w-[56%] lg:relative lg:w-full lg:flex-1 lg:group-last:w-[36%] lg:group-last:flex-none" : cn("aspect-square", index % 5 % 2 === 1 && "max-lg:group-last:aspect-[3/2]"))}>
        <Pic
          src={product.image_url}
          alt=""
          priority={priority}
          sizes={wide ? "(max-width:1024px) 60vw, 46vw" : "(max-width:1024px) 48vw, 23vw"}
          className={cn(
            "p-2.5 transition-transform lg:p-4 duration-500 group-hover:scale-105 motion-reduce:transition-none",
            wide && "p-1.5 lg:p-10",
            f.soldOut && "opacity-40 grayscale",
          )}
        />
        <CardClip product={product} locale={locale} />
        <PhotoLink href={f.href} />
        {onPhoto && action && <div className={cn("absolute end-3 z-10", own ? "bottom-3" : "bottom-0")}>{action}</div>}
      </div>
      <div className={cn("relative flex flex-1 flex-col p-4 pt-0", own && "pt-3", wide && cn("justify-between pt-4 lg:w-full lg:flex-none lg:p-7 lg:group-last:w-[64%]", own ? "w-[44%] lg:pt-5" : "w-[54%] lg:pt-0 lg:group-last:pt-7"))}>
        <div>
          <h3 className={cn("line-clamp-2 font-bk-body text-[14px] font-medium leading-[1.55]", wide && "font-bk-display text-[21px] font-bold leading-[1.4] lg:text-[34px]", readingTextClass(locale))}>
            {/* The whole tile opens the product. */}
            <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
              {f.name}
            </StoreLink>
          </h3>
          {(f.colours.length > 0 || f.low || f.soldOut) && (
            <p className="mt-1.5 flex items-center gap-1.5 font-bk-body text-[12px] font-bold">
              {f.colours.map((c) => (
                <span key={c.label} aria-hidden="true" className={cn("h-3.5 w-3.5 rounded-full border border-bk-ink/15", !c.available && "opacity-30")} style={{ backgroundColor: c.hex }} />
              ))}
              {f.soldOut ? t2String("sold_out", locale) : f.low ? t2String("left", locale, { n: f.left }) : null}
            </p>
          )}
        </div>
        <div className="mt-auto flex items-end justify-between gap-1 pt-3">
          <p className="min-w-0">
            {f.off !== null && (
              <span className="block font-bk-body text-[12px] tabular-nums text-bk-ink-soft">
                <s>
                  <bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi>
                </s>{" "}
                <b className="text-bk-danger">
                  <bdi>{formatPercent(f.off, locale)}</bdi>
                </b>
              </span>
            )}
            <bdi className={cn("block whitespace-nowrap font-bk-display text-[21px] font-bold leading-tight tabular-nums", wide && (price.amount.length > (own ? 7 : 8) ? "text-[23px] lg:text-[40px]" : "text-[28px] lg:text-[40px]"))}>{price.amount}</bdi>
            <span className="block font-bk-body text-[11px] text-bk-ink-soft">{price.currency}</span>
          </p>
          {!onPhoto && action}
        </div>
      </div>
    </article>
  );
}

const HEAD = "px-2 font-bk-display text-[34px] font-bold leading-[1.25] text-bk-ink text-balance lg:text-[56px]";

export const voltGrid: LookGrid = {
  Card: VoltCard,
  gridClassName: "grid grid-flow-dense grid-cols-2 gap-1.5 lg:grid-cols-4 lg:gap-2",
  boxClassName: `volt-box -mx-2 lg:mx-0 ${WIDE_BOX}`,
  moreClassName: "w-full justify-between font-bk-display lg:w-auto lg:min-w-[420px] min-h-[68px] rounded-[24px] bg-bk-ink px-6 text-[20px] font-bold text-bk-surface lg:min-h-20",
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn("mb-4 mt-6 lg:mb-8 lg:mt-14", flow(locale))}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className={HEAD}>
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="px-2 font-bk-body text-[15px] text-bk-ink-soft">
          {subheading}
        </p>
      )}
    </div>
  ),
  CategoryHead: ({ ctx, count }) => {
    const { locale } = ctx.runtime;
    const photo = ctx.category?.banner_url || ctx.category?.image_url;
    const cut = ctx.products[0]?.image_url;
    return (
      <div className={cn("mb-1.5 flex gap-1.5 lg:mb-2 lg:gap-2", flow(locale))}>
        <Paint look="volt" css={VOLT_PARTS} />
        <div className="flex min-h-44 min-w-0 flex-[1.7] flex-col justify-between rounded-[24px] bg-bk-primary p-5 text-bk-on-primary lg:min-h-72 lg:flex-[3] lg:p-9">
          <bdi className="self-end font-bk-body text-[17px] font-bold tabular-nums lg:text-[26px]" aria-label={formatCount(count, locale, { other: "{count}" })}>
            {count}
          </bdi>
          <div className={TITLE_BOX}>
            <h1 className="text-balance font-bk-display text-[34px] font-bold leading-[1.2] lg:text-[80px]" style={wholeWords(ctx.category?.name ?? "", "clamp(40px,6.7vw,96px)")}>
              {ctx.category?.name}
            </h1>
            {ctx.category?.description && <p className="max-w-prose font-bk-body text-[15px] leading-relaxed">{ctx.category.description}</p>}
          </div>
        </div>
        {(photo || cut) && (
          <div className="relative flex-1 overflow-hidden rounded-[24px] bg-bk-surface-alt">
            <Pic src={photo || cut} alt="" mode={photo ? "fill" : "cut"} priority sizes="(max-width:1024px) 40vw, 26vw" className={cn("volt-photo", !photo && "p-3 lg:p-8")} />
          </div>
        )}
      </div>
    );
  },
};
