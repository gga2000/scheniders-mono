// =====================================================================
// CatalogCard — the Souq product card (`card_style: "catalog"`)
// =====================================================================
// White card, the photo on a light tile with the add button on its corner
// (it turns into a stepper there), the name, one key spec line the merchant
// picks, and the price with the old price struck beside it on a sale. The
// button sits on the photo so the price keeps the card's full width: a
// seven-digit price and a stepper do not fit side by side on a phone.
// Stock words come from real stock only: «باقي 3» at or under the
// merchant's threshold, «خلص» when nothing is left (photo greyed, no add).
// A product sold by variant cannot be added without a choice, so its
// button opens the product page instead; a box opens the box builder.
// A gift shop's cards (`action: "gift"`) add nothing to a cart: the corner
// says «أهديها» and opens the gift's page, where the card is written.
// A booking shop's cards (`action: "book"`) add nothing either: the corner
// says «احجز» and opens the booking with that service already chosen.
// =====================================================================

import Image from "next/image";
import { isBookableService, type LocaleCode } from "@scheniders/shared";
import { ClipMark } from "./clip-mark";
import type { Product } from "../types";
import { bookingString } from "./booking-strings";
import { boxBuilderPath, isBoxProduct } from "./box";
import { CatalogCardAdd } from "./catalog-card-add";
import { formatPrice } from "./format";
import { isOptimizableImageHost } from "./image";
import { keySpecLine } from "./key-spec";
import { productTint } from "./product-tint";
import { giftString } from "./gift-strings";
import { cardName } from "./product-name";
import { souqString } from "./souq-strings";
import { readsRtl } from "./reading";
import { unitsLeft } from "./stock";
import { StoreLink } from "./store-context";
import { cn, PRESSABLE } from "./utils";

export function CatalogCard({
  product,
  locale,
  keySpecKey,
  lowStockThreshold,
  priority = false,
  tinted = false,
  action = "add",
}: {
  product: Product;
  locale: LocaleCode;
  /** Attribute key whose value shows under the name. */
  keySpecKey?: string;
  lowStockThreshold?: number;
  priority?: boolean;
  /** The photo sits on the product's own tint (Beauty) instead of grey. */
  tinted?: boolean;
  /** "gift": the corner opens the product page to send it as a gift.
   *  "book": the corner opens the booking with this service chosen. */
  action?: "add" | "gift" | "book";
}) {
  const href = `/products/${encodeURIComponent(product.slug ?? product.id)}`;
  // A service is a time, not a stock count: it is never sold out or "low".
  const service = isBookableService(product);
  const left = unitsLeft(product);
  const soldOut = !service && left <= 0;
  const low = !soldOut && !service && lowStockThreshold != null && left <= lowStockThreshold;
  const spec = keySpecLine(product.attributes, keySpecKey, locale);
  const name = cardName(product);
  const compareAt = product.compare_at_price;
  const onSale = compareAt != null && compareAt > product.price;
  const rtl = readsRtl(locale);
  // A box is filled in the builder, never added empty.
  const box = isBoxProduct(product);

  return (
    <article
      data-catalog-card
      // The document is LTR in every locale; the card sets its own reading
      // direction, so its rows start on the reader's side wherever it sits
      // (the catalogue grid, a shelf, the finder's sheet).
      className={cn("flex flex-col gap-2 p-2", rtl ? "[direction:rtl]" : "[direction:ltr]")}
      style={{
        backgroundColor: "var(--bk-surface-alt, #ffffff)",
        borderRadius: "var(--bk-radius-card, 1.375rem)",
        border: "1px solid var(--bk-divider, rgb(14 20 32 / 0.08))",
      }}
    >
      <div className="relative">
        <StoreLink
          href={href}
          className="relative block aspect-square overflow-hidden"
          style={{
            backgroundColor: tinted ? productTint(product) : "var(--bk-surface, #f2f4f8)",
            borderRadius: "calc(var(--bk-radius-card, 1.375rem) - 0.375rem)",
          }}
        >
          {product.image_url ? (
            <Image
              src={product.image_url}
              alt={name}
              fill
              priority={priority}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
              unoptimized={!isOptimizableImageHost(product.image_url)}
              className={cn("object-contain p-3", soldOut && "opacity-50 grayscale")}
            />
          ) : null}
          {!soldOut && <ClipMark product={product} corner={rtl ? "top-left" : "top-right"} />}
          {(soldOut || low) && (
            <span
              data-stock-tag={soldOut ? "sold_out" : "low"}
              data-i18n-field
              // On the reading corner: the card's own direction makes
              // `start` the right corner in Arabic.
              className="absolute start-2 top-2 rounded-full px-2.5 py-1 font-bk-body text-[11px] font-bold"
              style={
                soldOut
                  ? { backgroundColor: "var(--bk-ink, #0e1420)", color: "var(--bk-surface-alt, #ffffff)" }
                  : { backgroundColor: "var(--bk-surface-alt, #ffffff)", color: "var(--bk-danger-text, #b54708)" }
              }
            >
              {soldOut ? souqString("sold_out", locale) : souqString("left", locale, { count: left })}
            </span>
          )}
        </StoreLink>
        {soldOut ? null : (
          <div className="absolute bottom-2 end-2">
            {box ? (
              <StoreLink
                href={boxBuilderPath(product.id)}
                className={cn("inline-flex min-h-11 items-center rounded-full px-4 font-bk-body text-sm font-bold", PRESSABLE)}
                style={{ backgroundColor: "var(--bk-primary, #1f5bff)", color: "var(--bk-on-primary, #ffffff)" }}
              >
                {souqString("fill_box", locale)}
              </StoreLink>
            ) : action === "gift" ? (
              <StoreLink
                href={href}
                data-gift-open={product.id}
                aria-label={giftString("give_name", locale, { name })}
                className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 font-bk-body text-sm font-bold", PRESSABLE)}
                style={{ backgroundColor: "var(--bk-ink, #2b2233)", color: "var(--bk-surface, #fcf8f5)" }}
              >
                <svg aria-hidden viewBox="0 0 24 24" className="size-4 flex-none" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
                </svg>
                {giftString("give_it", locale)}
              </StoreLink>
            ) : action === "book" && isBookableService(product) ? (
              <StoreLink
                href={`/?service=${encodeURIComponent(product.id)}#book`}
                data-booking-book={product.id}
                aria-label={bookingString("pick_service", locale, { name })}
                className={cn("inline-flex min-h-11 items-center rounded-full px-4 font-bk-body text-sm font-bold", PRESSABLE)}
                style={{ backgroundColor: "var(--bk-primary, #1f5bff)", color: "var(--bk-on-primary, #ffffff)" }}
              >
                {bookingString("book", locale)}
              </StoreLink>
            ) : product.sold_by_variant ? (
              <StoreLink
                href={href}
                className={cn("inline-flex min-h-11 items-center rounded-full px-4 font-bk-body text-sm font-bold", PRESSABLE)}
                style={{ backgroundColor: "var(--bk-primary, #1f5bff)", color: "var(--bk-on-primary, #ffffff)" }}
              >
                {souqString("choose", locale)}
              </StoreLink>
            ) : (
              <CatalogCardAdd product={product} maxQty={left} locale={locale} />
            )}
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-1">
        <StoreLink href={href} data-i18n-field className="line-clamp-2 font-bk-display text-sm font-bold leading-snug text-bk-ink">
          {name}
        </StoreLink>
        {spec && (
          <p data-key-spec className="mt-0.5 line-clamp-1 font-bk-body text-xs text-bk-ink-soft">
            {spec}
          </p>
        )}
      </div>

      <div data-catalog-price className="flex flex-wrap items-baseline gap-x-1.5 px-1 pb-0.5">
        <bdi className="font-bk-display text-base font-black tabular-nums text-bk-ink">
          {formatPrice(product.price, locale)}
        </bdi>
        {onSale && (
          <s data-compare-at className="font-bk-body text-xs tabular-nums text-bk-ink-soft">
            <bdi>{formatPrice(compareAt, locale)}</bdi>
          </s>
        )}
      </div>
    </article>
  );
}
