// =====================================================================
// ShowroomCard — the Showroom product card (`card_style: "showroom"`)
// =====================================================================
// One piece per row on a big sand panel: the product photo standing in
// the middle with a soft shadow under it (a cut-out on a clear background
// looks best), the name, its size from the merchant's own dimensions
// («230 × 96 سم»), the making time when it is made to order, and the
// price. «حسب الطلب» only when the merchant marked the product so; «خلص»
// only from real stock. Every second panel takes a warmer tint.
// =====================================================================

import Image from "next/image";
import { leadTimeLine, pieceSizeLine, type LocaleCode } from "@scheniders/shared";
import { ClipMark } from "./clip-mark";
import type { Product } from "../types";
import { formatPriceParts } from "./format";
import { isOptimizableImageHost } from "./image";
import { readsRtl } from "./reading";
import { editorialUnitsLeft } from "./editorial-card";
import { cardName } from "./product-name";
import { showroomString } from "./showroom-strings";
import { souqString } from "./souq-strings";
import { StoreLink } from "./store-context";
import { MaterialIcon } from "./primitives";
import { cn, PRESSABLE } from "./utils";

/** The second panel tint: the sand warmed by a little of the brand colour. */
export const SHOWROOM_WARM_PANEL = "color-mix(in srgb, var(--bk-primary) 9%, var(--bk-surface-alt))";

export function ShowroomCard({
  product,
  locale,
  warm = false,
  priority = false,
}: {
  product: Product;
  locale: LocaleCode;
  /** Takes the warmer of the two panel tints. */
  warm?: boolean;
  priority?: boolean;
}) {
  const href = `/products/${encodeURIComponent(product.slug ?? product.id)}`;
  const name = cardName(product);
  const soldOut = editorialUnitsLeft(product) <= 0;
  const size = product.dimensions ? pieceSizeLine(product.dimensions, locale) : null;
  const lead = leadTimeLine(product, locale);
  const price = formatPriceParts(product.price, locale);
  const tag = soldOut ? souqString("sold_out", locale) : product.made_to_order ? showroomString("made_to_order", locale) : null;
  // The document is LTR in every locale: the Arabic row takes the reading
  // direction with a class and each line its direction (and so its edge)
  // from its words.
  const rtl = readsRtl(locale);

  return (
    <StoreLink
      href={href}
      data-showroom-card={product.id}
      aria-label={name}
      className={cn("group relative block overflow-hidden rounded-[2rem] px-5 pb-[18px] pt-[22px]", PRESSABLE)}
      style={{ background: warm ? SHOWROOM_WARM_PANEL : "var(--bk-surface-alt)" }}
    >
      {tag && (
        <span
          data-showroom-tag={soldOut ? "sold_out" : "made_to_order"}
          className={cn("absolute top-4 z-[1] rounded-full", rtl ? "right-[18px]" : "left-[18px]", "bg-bk-surface px-2.5 py-1 font-bk-body text-[11.5px] font-semibold text-bk-ink")}
        >
          {tag}
        </span>
      )}
      <span className="relative mx-auto block h-[170px] w-[88%] md:h-[230px]">
        {product.image_url && (
          <Image
            src={product.image_url}
            alt=""
            fill
            priority={priority}
            sizes="(max-width: 640px) 80vw, 40vw"
            unoptimized={!isOptimizableImageHost(product.image_url)}
            className={cn(
              "object-contain drop-shadow-[0_22px_14px_color-mix(in_srgb,var(--bk-ink)_22%,transparent)] transition-transform duration-700 motion-reduce:transition-none group-hover:scale-[1.04] group-active:scale-[1.04]",
              soldOut && "opacity-60 grayscale",
            )}
          />
        )}
        {!soldOut && <ClipMark product={product} corner={rtl ? "top-left" : "top-right"} className="overflow-hidden rounded-[1.5rem]" />}
      </span>
      <span className={cn("mt-3 flex items-end justify-between gap-2.5", rtl && "[direction:rtl]")}>
        <span className="min-w-0">
          <b data-i18n-field className="block font-bk-display text-[23px] font-semibold leading-[1.4] text-bk-ink">{name}</b>
          {size && <span data-showroom-size data-i18n-field className="block font-bk-body text-[12.5px] font-medium text-bk-ink-soft">{size}</span>}
          {lead && <span data-showroom-lead data-i18n-field className="block font-bk-body text-[12.5px] font-medium text-bk-ink-soft">{lead}</span>}
        </span>
        <bdi className="shrink-0 whitespace-nowrap font-bk-body text-[17px] font-semibold tabular-nums text-bk-ink">
          {price.amount}
          <small className="ms-1 text-[0.7em] font-medium">{price.currency}</small>
        </bdi>
      </span>
    </StoreLink>
  );
}

/**
 * product_grid `layout: "list"`: compact rows (photo on sand, name, price,
 * a chevron), for «تكمّل الغرفة» under a product. Sold out says so.
 */
export function ProductList({ products, locale, heading }: { products: Product[]; locale: LocaleCode; heading: string }) {
  const rtl = readsRtl(locale);
  // The product page's column on a wide screen, read from the reader's side.
  return (
    <section data-product-list className="px-4 py-bk-md">
      <div className={cn("mx-auto max-w-xl", rtl && "[direction:rtl]")}>
        {heading && <h2 className="mb-2.5 font-bk-display text-lg font-semibold text-bk-ink">{heading}</h2>}
        <div className="grid gap-2">
          {products.map((p) => {
            const price = formatPriceParts(p.price, locale);
            const soldOut = editorialUnitsLeft(p) <= 0;
            return (
              <StoreLink
                key={p.id}
                href={`/products/${encodeURIComponent(p.slug ?? p.id)}`}
                data-list-row={p.id}
                className={cn("flex min-w-0 items-center gap-3 rounded-[1.4rem] bg-bk-surface-alt p-2.5", rtl ? "pl-4" : "pr-4", PRESSABLE)}
              >
                <span className="relative block h-[66px] w-[86px] shrink-0 overflow-hidden rounded-2xl" style={{ background: SHOWROOM_WARM_PANEL }}>
                  {p.image_url && (
                    <Image src={p.image_url} alt="" fill sizes="86px" unoptimized={!isOptimizableImageHost(p.image_url)} className={cn("object-contain p-1.5", soldOut && "opacity-60 grayscale")} />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col items-start">
                  <b data-i18n-field className="block max-w-full truncate font-bk-display text-[17px] font-semibold text-bk-ink">{cardName(p)}</b>
                  {soldOut ? (
                    <span className="font-bk-body text-[13px] font-semibold text-bk-ink-soft">{souqString("sold_out", locale)}</span>
                  ) : (
                    <bdi className="whitespace-nowrap font-bk-body text-[14px] font-semibold tabular-nums text-bk-ink">
                      {price.amount}
                      <small className="ms-1 text-[0.7em] font-medium">{price.currency}</small>
                    </bdi>
                  )}
                </span>
                <MaterialIcon name="chevron_left" className={cn("text-xl text-bk-ink-soft", !rtl && "rotate-180")} />
              </StoreLink>
            );
          })}
        </div>
      </div>
    </section>
  );
}
