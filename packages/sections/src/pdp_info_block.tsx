// =====================================================================
// Section — pdp_info_block
// =====================================================================
// PDP info header: product name + price + rating + sale badge + SKU
// + optional stock-urgency line.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { leadTimeLine, resolveI18n, type LocaleCode } from "@scheniders/shared";
import {
  ScribbleHeading,
  Section,
  Sticker,
  MaterialIcon,
} from "./helpers/primitives";
import { formatPrice, formatPriceParts, formatSavings } from "./helpers/format";
import { nameWidth } from "./helpers/name-width";
import { keepPlus, keepUnits } from "./helpers/product-name";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const schema = z.object({
  show_stock_urgency: z.boolean(),
  show_5_star_rating: z.boolean(),
  show_sku: z.boolean(),
  sale_sticker_label_i18n: i18nStringOptional,
  /** "calm" (Showroom): the category as a small kicker, the name in the
   *  display face, the short description, then the price with the making
   *  time beside it when the product is made to order. The name carries
   *  how wide it is (`--name-ems`), for a look that sizes it by its length.
   *  Absent = the original block, byte-identical. */
  layout: z.enum(["calm"]).optional().catch(undefined),
  /** "plain": the calm catalogue header (Souq). The name as a plain title
   *  over the product's short description, a flat sale tag, the price with
   *  the old one struck beside it and the saving, the making time or the
   *  stock words, in one column that starts on the reader's side. Absent:
   *  the Candy Bento header, unchanged. */
  look: z.enum(["plain"]).optional().catch(undefined),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  show_stock_urgency: true,
  // Off by default: this is a static decorative "5.0" with no real data behind
  // it. Genuine ratings come from the product_reviews section. Merchants can
  // still opt in, but no store ships a fake rating unknowingly.
  show_5_star_rating: false,
  show_sku: false,
  sale_sticker_label_i18n: { en: "On sale", ar: "تخفيض", ku: "داشکاندن" },
};

const LINES = {
  only_left: { ar: "باقي {n} بس", en: "Only {n} left", ku: "تەنها {n} ماوە" },
  saves: { ar: "وفّر {n}", en: "Save {n}", ku: "{n} پاشەکەوت بکە" },
  sku: { ar: "الرمز", en: "SKU", ku: "کۆد" },
  five_of_five: { ar: "5.0 من 5", en: "5.0 / 5", ku: "5.0 لە 5" },
} satisfies Record<string, Record<LocaleCode, string>>;

function line(key: keyof typeof LINES, locale: LocaleCode, n: string | number = ""): string {
  return LINES[key][locale].replace("{n}", () => String(n));
}

function PdpInfoBlockRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const product = ctx.product;
  if (!product) return null;
  const locale = ctx.runtime.locale;
  const saleLabel = resolveI18n(props.sale_sticker_label_i18n, locale);

  const onSale =
    product.compare_at_price != null && product.compare_at_price > product.price;
  const savings = onSale
    ? formatSavings(product.compare_at_price ?? 0, product.price)
    : null;

  // Stock urgency uses BaseProduct's stock_quantity / reserved_quantity. A
  // product sold in sizes or colours keeps its count on those, not on itself:
  // the picker says how few are left of the one that is chosen.
  const available = Math.max(
    0,
    (product.stock_quantity ?? 0) - (product.reserved_quantity ?? 0),
  );
  const lowStock = !product.variants?.length && available > 0 && available <= 5 ? available : null;

  if (props.layout === "calm") {
    const kicker = ctx.categories.find((c) => c.id === product.category_id)?.name ?? "";
    const lead = leadTimeLine(product, locale);
    const price = formatPriceParts(product.price, locale);
    const rtl = readsRtl(locale);
    // The product page's column on a wide screen. The document is LTR in
    // every locale: the column takes the reader's direction, and its lines
    // keep to the page language's side, so an Arabic name on an English
    // page lines up with the price under it.
    return (
      <section data-pdp-info="calm" className="px-[22px] pb-2 pt-6 md:px-4">
        <div className={cn("mx-auto max-w-xl", rtl ? "text-right [direction:rtl]" : "text-left [direction:ltr]")}>
          {kicker && <p className="font-bk-body text-[12.5px] font-semibold text-bk-primary-text">{kicker}</p>}
          <h1
            className="font-bk-display text-[32px] font-semibold leading-[1.35] text-bk-ink text-balance"
            style={{ "--name-ems": nameWidth(product.name) } as CSSProperties}
          >
            {keepPlus(product.name)}
          </h1>
          {product.short_description && (
            <p className="mt-1 font-bk-body text-[14.5px] leading-[1.85] text-bk-ink-soft">{product.short_description}</p>
          )}
          <div className="mt-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <bdi className="whitespace-nowrap font-bk-body text-[27px] font-semibold tabular-nums text-bk-ink">
              {price.amount}
              <small className="ms-1 text-[0.6em] font-medium">{price.currency}</small>
            </bdi>
            {onSale && product.compare_at_price != null && (
              <bdi className="font-bk-body text-base text-bk-ink-soft line-through">{formatPrice(product.compare_at_price, locale)}</bdi>
            )}
            {lead && (
              <span data-pdp-lead data-i18n-field className="font-bk-body text-[13px] font-medium text-bk-ink-soft">
                {lead}
              </span>
            )}
          </div>
          {props.show_stock_urgency && lowStock != null && !lead && (
            <p className="mt-1 font-bk-body text-sm font-semibold text-bk-primary-text">
              {line("only_left", locale, lowStock)}
            </p>
          )}
        </div>
      </section>
    );
  }
  if (props.look === "plain") {
    const rtl = readsRtl(locale);
    const saving = onSale
      ? formatSavings(product.compare_at_price ?? 0, product.price, locale)
      : null;
    const lead = leadTimeLine(product, locale);
    // The document is LTR in every locale: the column takes the reader's
    // direction, so the price starts on the right in Arabic. The title is
    // aligned by the page's language, not its own words, so an English
    // product name still lines up with the Arabic price under it.
    return (
      <Section density="dense">
        <div
          data-pdp-info-plain
          className={cn("mx-auto flex max-w-xl flex-col gap-bk-xs", rtl ? "[direction:rtl]" : "[direction:ltr]")}
        >
          {onSale && saleLabel && (
            <span
              className="self-start rounded-full px-2.5 py-1 font-bk-body text-xs font-bold"
              style={{ backgroundColor: "var(--bk-primary-soft, #e6edff)", color: "var(--bk-primary-text, #1f5bff)" }}
            >
              {saleLabel}
            </span>
          )}
          <h1
            className={cn(
              "font-bk-display text-2xl font-black leading-tight text-bk-ink text-balance sm:text-3xl",
              rtl ? "text-right" : "text-left",
            )}
            style={{ "--name-ems": nameWidth(product.name) } as CSSProperties}
          >
            {keepPlus(keepUnits(product.name))}
          </h1>
          {product.short_description && (
            <p data-pdp-short className={cn("whitespace-pre-line font-bk-body text-[15px] leading-relaxed text-bk-ink-soft", rtl ? "text-right" : "text-left")}>
              {product.short_description}
            </p>
          )}
          <div className="flex flex-wrap items-baseline gap-x-bk-sm gap-y-1">
            <bdi className="font-bk-display text-3xl font-black tabular-nums text-bk-ink">
              {formatPrice(product.price, locale)}
            </bdi>
            {onSale && product.compare_at_price != null && (
              <s className="font-bk-body text-base tabular-nums text-bk-ink-soft">
                <bdi>{formatPrice(product.compare_at_price, locale)}</bdi>
              </s>
            )}
            {saving && (
              <span className="font-bk-body text-sm font-bold" style={{ color: "var(--bk-success-text, #14804a)" }}>
                {line("saves", locale, saving)}
              </span>
            )}
          </div>
          {lead && (
            <p data-pdp-lead className="font-bk-body text-[15px] font-bold text-bk-ink">
              {lead}
            </p>
          )}
          {props.show_stock_urgency && lowStock != null && !lead && (
            <p data-pdp-stock className="font-bk-body text-sm font-bold" style={{ color: "var(--bk-danger-text, #b54708)" }}>
              {line("only_left", locale, lowStock)}
            </p>
          )}
          {props.show_sku && product.sku && (
            <p className="font-bk-body text-xs text-bk-ink-soft">
              {line("sku", locale)}: <bdi>{product.sku}</bdi>
            </p>
          )}
        </div>
      </Section>
    );
  }

  return (
    <Section>
      <div className="space-y-bk-sm">
        <div className="flex items-start gap-bk-sm flex-wrap">
          <ScribbleHeading color="pink" as="h1" className="flex-1 min-w-0">
            {keepPlus(product.name)}
          </ScribbleHeading>
          {onSale && (
            <Sticker bg="pink" rotate={-4} size="md">
              {saleLabel}
            </Sticker>
          )}
        </div>
        {props.show_5_star_rating && (
          <div
            className="flex items-center gap-1 text-bk-primary"
            aria-label="5 star rating"
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <MaterialIcon key={i} name="star" className="text-xl" />
            ))}
            <span className="ml-1 font-label font-bold text-xs uppercase tracking-[0.2em] text-bk-ink-soft">
              {line("five_of_five", locale)}
            </span>
          </div>
        )}
        <div className="flex items-baseline gap-bk-sm flex-wrap">
          <span className="font-display font-black text-3xl sm:text-4xl text-bk-ink">
            <bdi>{formatPrice(product.price, locale)}</bdi>
          </span>
          {onSale && product.compare_at_price != null && (
            <span className="font-body text-lg text-bk-ink-soft line-through">
              <bdi>{formatPrice(product.compare_at_price, locale)}</bdi>
            </span>
          )}
          {savings && (
            <span className="font-label font-bold text-xs uppercase tracking-[0.2em] text-bk-primary-text">
              {line("saves", locale, savings)}
            </span>
          )}
        </div>
        {props.show_stock_urgency && lowStock != null && (
          <p className="font-label font-bold text-sm uppercase tracking-[0.15em] text-bk-primary-text inline-flex items-center gap-bk-xs">
            <MaterialIcon name="local_fire_department" className="text-xl" />
            {line("only_left", locale, lowStock)}
          </p>
        )}
        {props.show_sku && product.sku && (
          <p className="font-label text-xs uppercase tracking-[0.2em] text-bk-ink-soft">
            {line("sku", locale)}: {product.sku}
          </p>
        )}
      </div>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "pdp_info_block",
  category: "page",
  name: { en: "Product info", ar: "تفاصيل المنتج" },
  description: {
    en: "Product name, price, rating, sale badge, and stock urgency.",
    ar: "اسم المنتج والسعر والتقييم وشارة التخفيض ومدى توفّر المخزون.",
  },
  thumbnail: "/sections/pdp_info_block.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: PdpInfoBlockRender,
};

registerSection(definition);
export default definition;
