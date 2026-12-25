// =====================================================================
// EditorialCard — the Boutique product card (`card_style: "editorial"`)
// =====================================================================
// A portrait photo with big rounded corners, the sizes on a glass strip
// across its foot (a size that cannot be bought is struck through, never
// hidden), the name under it, then the price and up to four colour dots.
// Sizes and colours come from the product's real variants only: a product
// sold without them shows neither row. Stock words come from real stock:
// «باقي 2» at or under the merchant's threshold, «خلص» when nothing is
// left. The whole card opens the product page, where the size is picked.
// =====================================================================

import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { ClipMark } from "./clip-mark";
import type { Product } from "../types";
import { formatPrice } from "./format";
import { isOptimizableImageHost } from "./image";
import { cardName } from "./product-name";
import { readsRtl } from "./reading";
import { souqString } from "./souq-strings";
import { unitsLeft } from "./stock";
import { StoreLink } from "./store-context";
import { cn, PRESSABLE } from "./utils";
import { productAxes } from "./variant-axes";

const MAX_DOTS = 4;
const MAX_SIZES = 5;

/** Units a shopper can still buy: across the variants for a product sold by variant. */
export function editorialUnitsLeft(product: Product): number {
  const rows = product.variants?.length
    ? product.variants.map((v) => Math.max(0, (v.stock_quantity ?? 0) - (v.reserved_quantity ?? 0)))
    : (product.variant_summary ?? []).map((v) => v.available);
  return rows.length > 0 ? rows.reduce((a, b) => a + b, 0) : unitsLeft(product);
}

export function EditorialCard({
  product,
  locale,
  lowStockThreshold,
  priority = false,
  lowered = false,
}: {
  product: Product;
  locale: LocaleCode;
  lowStockThreshold?: number;
  priority?: boolean;
  /** Sits lower than its neighbour (the staggered magazine grid). */
  lowered?: boolean;
}) {
  const href = `/products/${encodeURIComponent(product.slug ?? product.id)}`;
  const name = cardName(product);
  const { colour, size } = productAxes(product);
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const low = !soldOut && lowStockThreshold != null && left <= lowStockThreshold;
  const dots = colour?.values.slice(0, MAX_DOTS) ?? [];
  const sizes = size?.values.slice(0, MAX_SIZES) ?? [];

  return (
    <article data-editorial-card className={cn("flex flex-col", lowered && "mt-bk-lg")}>
      <StoreLink href={href} className={cn("group block", PRESSABLE)} aria-label={name}>
        <span
          className="relative block aspect-[3/4] overflow-hidden"
          style={{
            backgroundColor: "var(--bk-surface-alt, #e9e7e1)",
            borderRadius: "var(--bk-radius-card, 1.75rem)",
          }}
        >
          {product.image_url ? (
            <Image
              src={product.image_url}
              alt={name}
              fill
              priority={priority}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              unoptimized={!isOptimizableImageHost(product.image_url)}
              className={cn(
                "object-cover transition-transform duration-700 motion-reduce:transition-none group-hover:scale-[1.03]",
                soldOut && "opacity-60 grayscale",
              )}
            />
          ) : null}
          {!soldOut && <ClipMark product={product} corner={readsRtl(locale) ? "top-left" : "top-right"} />}
          {(soldOut || low) && (
            <span
              data-stock-tag={soldOut ? "sold_out" : "low"}
              data-i18n-field
              className={cn(
                "absolute top-2.5 rounded-full px-2.5 py-1 font-bk-body text-[11px] font-bold",
                readsRtl(locale) ? "right-2.5" : "left-2.5",
              )}
              style={
                soldOut
                  ? { backgroundColor: "var(--bk-ink, #15171a)", color: "var(--bk-surface, #ffffff)" }
                  : { backgroundColor: "var(--bk-surface, #ffffff)", color: "var(--bk-danger-text, #9a3b1e)" }
              }
            >
              {soldOut ? souqString("sold_out", locale) : souqString("left", locale, { count: left })}
            </span>
          )}
          {sizes.length > 0 && !soldOut && (
            <span
              data-card-sizes
              className="absolute inset-x-2 bottom-2 flex flex-wrap justify-center gap-1 rounded-full px-2 py-1.5 backdrop-blur-md"
              style={{ backgroundColor: "color-mix(in srgb, var(--bk-surface, #ffffff) 72%, transparent)" }}
            >
              {sizes.map((s) => (
                <span
                  key={s.label}
                  data-card-size={s.available ? "in" : "out"}
                  className={cn(
                    "min-w-6 px-1 text-center font-bk-body text-[11px] font-semibold tabular-nums",
                    !s.available && "line-through opacity-40",
                  )}
                  style={{ color: "var(--bk-ink, #15171a)" }}
                >
                  <bdi>{s.label}</bdi>
                </span>
              ))}
            </span>
          )}
        </span>
        <span className="mt-2 block px-1">
          <span data-i18n-field className="line-clamp-2 font-bk-body text-sm font-medium leading-snug text-bk-ink">
            {name}
          </span>
          {/* The grid around the card reads right to left in Arabic, so the
              price leads on the reading side without a flip of its own. */}
          <span className="mt-1 flex items-center justify-between gap-2">
            <bdi className="font-bk-display text-base font-bold tabular-nums text-bk-ink">
              {formatPrice(product.price, locale)}
            </bdi>
            {dots.length > 0 && (
              <span data-card-colours className="flex items-center gap-1" aria-hidden="true">
                {dots.map((c) => (
                  <span
                    key={c.label}
                    className={cn("h-3.5 w-3.5 rounded-full", !c.available && "opacity-30")}
                    style={{
                      backgroundColor: c.hex,
                      boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.12)",
                    }}
                  />
                ))}
              </span>
            )}
          </span>
        </span>
      </StoreLink>
    </article>
  );
}
