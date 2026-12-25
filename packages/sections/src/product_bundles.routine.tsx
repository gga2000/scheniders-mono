"use client";

// =====================================================================
// product_bundles — the routine layout
// =====================================================================
// One bundle as numbered steps. Each step is a row the shopper can switch
// off; the total is the steps that are on. The bundle's price and saving
// come from the shared bundle engine and show only with every step on:
// the checkout server applies a bundle only when all of its products are
// in the order, so a partial routine is charged the plain prices and is
// shown them. A sold-out step starts off and cannot be switched on.
// =====================================================================

import Image from "next/image";
import { useState } from "react";
import {
  computeBundleDiscounts,
  pixelContentsFromItems,
  resolveI18n,
  type Bundle,
  type LocaleCode,
} from "@scheniders/shared";
import type { Product } from "./types";
import { beautyString } from "./helpers/beauty-strings";
import { useCart } from "./helpers/cart-store";
import { formatPrice } from "./helpers/format";
import { isOptimizableImageHost } from "./helpers/image";
import { trackPixel } from "./helpers/pixels";
import { MaterialIcon } from "./helpers/primitives";
import { cardName } from "./helpers/product-name";
import { productTint } from "./helpers/product-tint";
import { readsRtl } from "./helpers/reading";
import { unitsLeft } from "./helpers/stock";
import { cn, PRESSABLE } from "./helpers/utils";

/** What the shopper pays for the steps that are on. Pure, so it is tested. */
export function routineTotals(
  bundle: Bundle,
  products: readonly Product[],
  on: ReadonlySet<string>,
): { regular: number; saving: number; total: number; complete: boolean } {
  const chosen = products.filter((p) => on.has(p.id));
  const regular = chosen.reduce((sum, p) => sum + p.price, 0);
  const complete = products.length > 0 && chosen.length === products.length;
  const saving = complete
    ? computeBundleDiscounts(
        chosen.map((p) => ({ product_id: p.id, price: p.price, quantity: 1 })),
        [bundle],
      ).total_amount_iqd
    : 0;
  return { regular, saving, total: regular - saving, complete };
}

export function RoutineBundle({
  bundle,
  products,
  heading,
  locale,
  column = false,
}: {
  bundle: Bundle;
  products: Product[];
  heading: string;
  locale: LocaleCode;
  /** Keep to the product page's buy column instead of the wider card. */
  column?: boolean;
}) {
  const addItem = useCart((s) => s.addItem);
  const [on, setOn] = useState<ReadonlySet<string>>(
    () => new Set(products.filter((p) => unitsLeft(p) > 0).map((p) => p.id)),
  );
  const [added, setAdded] = useState(false);
  const { regular, saving, total, complete } = routineTotals(bundle, products, on);
  const name = resolveI18n(bundle.name, locale).trim();

  const toggle = (id: string) => {
    setAdded(false);
    setOn((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addChosen = () => {
    const chosen = products.filter((p) => on.has(p.id));
    for (const p of chosen) {
      addItem({
        product_id: p.id,
        variant_id: null,
        name: p.name,
        variant_name: null,
        price: p.price,
        base_price: p.price,
        price_tiers: p.price_tiers,
        quantity: 1,
        image_url: p.image_url ?? null,
      });
    }
    trackPixel(
      "AddToCart",
      pixelContentsFromItems(chosen.map((p) => ({ product_id: p.id, price: p.price, quantity: 1 }))),
    );
    setAdded(true);
  };

  return (
    <section data-routine-bundle={bundle.id} className="px-bk-md py-bk-lg">
      {/* The document is LTR in every locale; in Arabic the card reads right
          to left by its own direction: the tick, then the step's words, then
          its photo, and the total on the right with the button at the far end. */}
      <div
        className={cn("mx-auto p-bk-md", column ? "max-w-xl" : "max-w-3xl", readsRtl(locale) && "[direction:rtl]")}
        style={{
          backgroundColor: "var(--bk-surface-alt, #f7efe9)",
          borderRadius: "var(--bk-radius-card, 1.75rem)",
        }}
      >
        {heading && <h2 className="font-bk-display text-2xl font-black text-bk-ink text-balance">{heading}</h2>}
        {name && <p className="mt-1 font-bk-body text-sm text-bk-ink-soft">{name}</p>}

        <ol className="mt-bk-sm flex flex-col gap-bk-xs">
          {products.map((p, i) => {
            const stepOn = on.has(p.id);
            const soldOut = unitsLeft(p) <= 0;
            const label = cardName(p);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  data-routine-step={p.id}
                  aria-pressed={stepOn}
                  disabled={soldOut}
                  aria-label={beautyString(stepOn ? "step_off" : "step_on", locale, { name: label })}
                  onClick={() => toggle(p.id)}
                  className={cn(
                    "flex w-full items-center gap-bk-sm p-2 text-start disabled:opacity-60",
                    PRESSABLE,
                  )}
                  style={{
                    backgroundColor: "var(--bk-surface, #fffcfa)",
                    borderRadius: "calc(var(--bk-radius-card, 1.75rem) - 0.5rem)",
                    opacity: stepOn || soldOut ? undefined : 0.6,
                  }}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                    style={
                      stepOn
                        ? { backgroundColor: "var(--bk-success, #2f6b4f)", color: "var(--bk-surface, #ffffff)" }
                        : { boxShadow: "inset 0 0 0 2px var(--bk-divider, rgb(43 31 35 / 0.2))" }
                    }
                  >
                    {stepOn && <MaterialIcon name="check" className="text-lg" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bk-body text-xs text-bk-ink-soft">
                      {beautyString("step", locale, { n: i + 1 })}
                    </span>
                    <span className="line-clamp-2 block font-bk-display text-sm font-bold text-bk-ink">{label}</span>
                    <bdi className="block font-bk-body text-xs tabular-nums text-bk-ink-soft">
                      {soldOut ? beautyString("sold_out", locale) : formatPrice(p.price, locale)}
                    </bdi>
                  </span>
                  <span
                    className="relative h-14 w-14 shrink-0 overflow-hidden"
                    style={{ backgroundColor: productTint(p), borderRadius: "0.875rem" }}
                  >
                    {p.image_url && (
                      <Image
                        src={p.image_url}
                        alt=""
                        fill
                        sizes="56px"
                        unoptimized={!isOptimizableImageHost(p.image_url)}
                        className="object-contain p-1"
                      />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="mt-bk-md flex flex-wrap items-end justify-between gap-bk-sm">
          <div>
            <p className="flex items-baseline gap-bk-xs">
              <bdi data-routine-total className="font-bk-display text-2xl font-black tabular-nums text-bk-ink">
                {formatPrice(total, locale)}
              </bdi>
              {saving > 0 && (
                <bdi className="font-bk-body text-sm tabular-nums text-bk-ink-soft line-through">
                  {formatPrice(regular, locale)}
                </bdi>
              )}
            </p>
            {saving > 0 ? (
              <p
                data-routine-saving
                className="mt-1 inline-block rounded-full px-2.5 py-0.5 font-bk-body text-xs font-bold"
                style={{ backgroundColor: "color-mix(in srgb, var(--bk-success, #2f6b4f) 14%, transparent)", color: "var(--bk-success-text, #2f6b4f)" }}
              >
                {beautyString("save", locale, { amount: formatPrice(saving, locale) })}
              </p>
            ) : (
              !complete &&
              bundle.value > 0 && (
                <p className="mt-1 font-bk-body text-xs text-bk-ink-soft">{beautyString("all_steps", locale)}</p>
              )
            )}
          </div>
          <button
            type="button"
            data-routine-add
            onClick={addChosen}
            disabled={on.size === 0}
            className={cn("inline-flex min-h-12 items-center gap-2 rounded-full px-bk-md font-bk-display text-sm font-bold disabled:opacity-50", PRESSABLE)}
            style={{ backgroundColor: "var(--bk-primary, #b4375a)", color: "var(--bk-on-primary, #ffffff)" }}
          >
            <MaterialIcon name={added ? "check" : "add_shopping_cart"} className="text-xl" />
            {beautyString(added ? "added" : "add_routine", locale)}
          </button>
        </div>
      </div>
    </section>
  );
}
