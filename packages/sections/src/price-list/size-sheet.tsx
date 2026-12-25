"use client";

import type { LocaleCode, PriceListEntry } from "@scheniders/shared";
import { BottomSheet } from "../helpers/bottom-sheet";
import { formatPrice } from "../helpers/format";
import { readingRowClass, readingTextClass } from "../helpers/reading";
import { cn } from "../helpers/utils";
import type { PriceListOrderable } from "./order";
import { Plus, Stepper } from "./stepper";
import { priceListString } from "./strings";

interface Props {
  entry: PriceListEntry;
  product: PriceListOrderable;
  locale: LocaleCode;
  /** The price of one size: its own in the store, the list's in wholesale. */
  priceOf: (variant: PriceListOrderable["variants"][number]) => number;
  countOf: (variantId: string) => number;
  maxOf: (variant: PriceListOrderable["variants"][number]) => number;
  onAdd: (variantId: string) => void;
  onLess: (variantId: string) => void;
  onType?: (variantId: string, count: number) => void;
}

/** The sizes of one product, each with its own plus and minus. */
export function SizeSheet({ entry, product, locale, priceOf, countOf, maxOf, onAdd, onLess, onType }: Props) {
  const total = product.variants.reduce((sum, v) => sum + countOf(v.id), 0);
  return (
    <BottomSheet
      locale={locale}
      title={entry.name}
      closeLabel={priceListString("close", locale)}
      trigger={
        <span className="pl-step" data-on={total > 0 ? "" : undefined} aria-label={priceListString("pick", locale, { name: entry.name })} role="img">
          <span className="pl-pick">{total > 0 ? total : <Plus />}</span>
        </span>
      }
    >
      <ul>
        {product.variants.map((variant) => (
          <li key={variant.id} className={cn("flex items-center gap-3 border-t border-bk-ink/10 py-2.5", readingRowClass(locale))}>
            <span className={cn("min-w-0 flex-1 font-bk-body text-base font-bold", readingTextClass(locale), variant.left <= 0 && "opacity-50")}>
              <bdi>{variant.name}</bdi>
              <small className="block text-sm font-medium opacity-70">
                <bdi>{formatPrice(priceOf(variant), locale)}</bdi>
              </small>
            </span>
            {maxOf(variant) <= 0 ? (
              <span className="font-bk-body text-sm font-semibold opacity-60">{priceListString("soldOut", locale)}</span>
            ) : (
              <Stepper
                name={`${entry.name} ${variant.name}`}
                count={countOf(variant.id)}
                label={String(countOf(variant.id))}
                max={maxOf(variant)}
                locale={locale}
                onAdd={() => onAdd(variant.id)}
                onLess={() => onLess(variant.id)}
                onType={onType && ((count) => onType(variant.id, count))}
              />
            )}
          </li>
        ))}
      </ul>
    </BottomSheet>
  );
}
