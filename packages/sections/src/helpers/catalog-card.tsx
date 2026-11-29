// =====================================================================
// CatalogCard — the Souq product card (`card_style: "catalog"`)
// =====================================================================
// White card, the photo on a light tile, the name, one key spec line the
// merchant picks, the price, and an add button that turns into a stepper.
// Stock words come from real stock only: «باقي 3» at or under the
// merchant's threshold, «خلص» when nothing is left (photo greyed, no add).
// A product sold by variant cannot be added without a choice, so its
// button opens the product page instead.
// =====================================================================

import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { CatalogCardAdd } from "./catalog-card-add";
import { formatPrice } from "./format";
import { isOptimizableImageHost } from "./image";
import { keySpecLine } from "./key-spec";
import { productTint } from "./product-tint";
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
}: {
  product: Product;
  locale: LocaleCode;
  /** Attribute key whose value shows under the name. */
  keySpecKey?: string;
  lowStockThreshold?: number;
  priority?: boolean;
  /** The photo sits on the product's own tint (Beauty) instead of grey. */
  tinted?: boolean;
}) {
  const href = `/products/${encodeURIComponent(product.slug ?? product.id)}`;
  const left = unitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const spec = keySpecLine(product.attributes, keySpecKey, locale);
  const name = cardName(product);

  return (
    <article
      data-catalog-card
      className="flex flex-col gap-2 p-2"
      style={{
        backgroundColor: "var(--bk-surface-alt, #ffffff)",
        borderRadius: "var(--bk-radius-card, 1.375rem)",
        border: "1px solid var(--bk-divider, rgb(14 20 32 / 0.08))",
      }}
    >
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
        {(soldOut || low) && (
          <span
            data-stock-tag={soldOut ? "sold_out" : "low"}
            data-i18n-field
            // The document is LTR, so `start` is always the left corner; the
            // tag sits on the reading corner by locale instead.
            className={cn(
              "absolute top-2 rounded-full px-2.5 py-1 font-bk-body text-[11px] font-bold",
              readsRtl(locale) ? "right-2" : "left-2",
            )}
            style={
              soldOut
                ? { backgroundColor: "var(--bk-ink, #0e1420)", color: "var(--bk-surface-alt, #ffffff)" }
                : { backgroundColor: "var(--bk-surface-alt, #ffffff)", color: "var(--bk-danger, #b54708)" }
            }
          >
            {soldOut ? souqString("sold_out", locale) : souqString("left", locale, { count: left })}
          </span>
        )}
      </StoreLink>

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

      <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
        <bdi className="font-bk-display text-base font-black tabular-nums text-bk-ink">
          {formatPrice(product.price, locale)}
        </bdi>
        {soldOut ? null : product.sold_by_variant ? (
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
    </article>
  );
}
