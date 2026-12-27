// Everything needed to buy, beside or under a product's photo: its name, its
// price, the options and the buttons. The options and the buy button are the
// store's own (`pdp_variants`, `pdp_add_to_cart`), so stock, choices, the
// pinned bar and the cart work exactly as they do everywhere else.

import type { I18nString } from "@scheniders/shared";
import { resolveI18n } from "@scheniders/shared";
import type { SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { discountPercent, formatPriceParts, formatSavings } from "../../helpers/format";
import { MaterialIcon } from "../../helpers/primitives";
import { cardName } from "../../helpers/product-name";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import addToCart from "../../pdp_add_to_cart";
import variants from "../../pdp_variants";
import { LowStock, cardLine, say } from "../t3/shared";
import { largestType } from "./type-size";

/** How a look sets a product's name: its weight, the room its letters need
 *  between two lines of Arabic (`leading`), and how much wider they are than
 *  the measured ones (`stretch`: Arabic, Latin). */
export interface NameType {
  name: string;
  leading: number;
  stretch: [number, number];
}

export interface BuyingProps {
  add_label_i18n: I18nString;
  whatsapp_label_i18n: I18nString;
  note_i18n?: I18nString;
  low_stock_threshold: number;
}

/** A name is as large as its letters allow in about two lines, so the long
 *  names shops really write leave the price and the button on the screen. */
function nameSize(name: string, { leading, stretch }: { leading: number; stretch: [number, number] }): string {
  const wider = stretch[/\p{Script=Arabic}/u.test(name) ? 0 : 1];
  return `clamp(1.3rem, ${largestType(name, { wide: "100cqw", high: "var(--tall)", leading, stretch: wider })}, var(--most))`;
}

/** The shared buy box with its hard outlines off: the counter is a soft
 *  pill, and the bar that follows the shopper has a hairline over it. That
 *  bar stays down while the buy box is on the screen, so the box begins at
 *  the button and not at the counter over it: on a short phone the counter
 *  alone would keep the bar away while there is no button to press. */
export const BUYING_CSS = `
.scene-buy>section:has(+.fixed){margin-top:3.25rem}
.scene-buy>section:has(+.fixed)>div{margin-top:-3.25rem}
.scene-buy .bg-bk-surface-alt{border:0!important;border-radius:var(--look-r,999px)!important;box-shadow:none!important}
.scene-buy .fixed{background:var(--bk-surface)!important;border-top:1px solid var(--bk-divider)!important;box-shadow:none!important}
.scene-buy [data-axes-stock]:empty{position:absolute}
`;

export function Buying({ product: p, type, props, ctx }: { product: Product; type: NameType; props: BuyingProps; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const now = formatPriceParts(p.price, locale);
  const off = discountPercent(p.price, p.compare_at_price);
  const saved = off === null ? null : formatSavings(p.compare_at_price ?? 0, p.price, locale);
  const line = cardLine(p);
  const name = cardName(p);
  const note = resolveI18n(props.note_i18n, locale);
  const Variants = variants.render;
  const Add = addToCart.render;
  return (
    <>
      <div className={cn("px-5 pt-7 [container-type:inline-size] lg:px-0 lg:pt-0", rtl ? "text-right" : "text-left")}>
        <h1 className={cn("break-words text-balance font-bk-display [--most:2.6rem] [--tall:6.8rem] lg:[--most:4.5rem] lg:[--tall:12rem]", type.name)} style={{ fontSize: nameSize(name, type), lineHeight: type.leading }}>{name}</h1>
        {line && <p className="mt-2 text-pretty text-[1.05rem] leading-relaxed text-bk-ink-soft lg:mt-4 lg:text-xl lg:leading-relaxed">{line}</p>}
        <p data-scene-price="" className={cn("mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-bk-display text-[2.6rem] leading-none tabular-nums lg:mt-8 lg:text-6xl", rtl && "flex-row-reverse", type.name)}>
          <span className={cn("inline-flex items-baseline gap-2", rtl && "flex-row-reverse")}>
            <bdi>{now.amount}</bdi>
            <span className="font-bk-body text-[0.4em] font-semibold">{now.currency}</span>
          </span>
          {off !== null && (
            <s className="font-bk-body text-xl font-normal opacity-60">
              <bdi>{formatPriceParts(p.compare_at_price ?? 0, locale).amount}</bdi>
            </s>
          )}
          {saved && <span className="font-bk-body text-base font-semibold text-bk-danger">{say(locale, `توفّر ${saved}`, `Save ${saved}`)}</span>}
        </p>
        <LowStock product={p} threshold={p.sold_by_variant ? 0 : props.low_stock_threshold} locale={locale} />
      </div>
      <div className="scene-buy pt-4 lg:pt-6 lg:[&_section]:px-0 [&_section>div]:max-w-none">
        <Variants props={{ ...variants.defaultProps, layout: "axes" }} ctx={ctx} />
        <Add
          props={{
            ...addToCart.defaultProps,
            primary_label_i18n: props.add_label_i18n,
            whatsapp_label_i18n: props.whatsapp_label_i18n,
            show_quantity_picker: true,
            sticky_on_mobile: true,
          }}
          ctx={ctx}
        />
        {note && (
          <p className={cn("flex items-center gap-2 px-5 pb-4 text-sm font-semibold lg:px-0", rtl && "flex-row-reverse")}>
            <MaterialIcon name="payments" className="text-xl" />
            {note}
          </p>
        )}
      </div>
    </>
  );
}
