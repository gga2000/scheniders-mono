"use client";

// =====================================================================
// GiftWrapToggle — the per-line «غلّفها هدية» switch
// =====================================================================
// Shown only when the store turned gift wrap on (its price comes from the
// store setting, and the server prices it again at checkout). Used by the
// kids buy panel before adding and by the cart lines after.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "./format";
import { kidsString } from "./kids-strings";
import { readsRtl } from "./reading";
import { cn } from "./utils";

function priceText(amount: number, locale: LocaleCode): string {
  const p = formatPriceParts(amount, locale);
  return `${p.amount} ${p.currency}`;
}

function Switch({ on }: { on: boolean }) {
  return (
    <i
      aria-hidden
      className={cn("relative h-7 w-[46px] flex-none rounded-full transition-colors", on ? "bg-bk-success" : "bg-bk-divider")}
    >
      <i className="absolute top-[3px] size-[22px] rounded-full bg-bk-surface shadow transition-[left] duration-300" style={{ left: on ? 21 : 3 }} />
    </i>
  );
}

export function GiftWrapToggle({
  on,
  onToggle,
  wrapPrice,
  locale,
  className,
  testId,
}: {
  on: boolean;
  onToggle: () => void;
  /** The store's wrap price per piece. */
  wrapPrice: number;
  locale: LocaleCode;
  className?: string;
  /** Marks the button for tests: `data-kids-wrap` or `data-cart-wrap`. */
  testId: "kids" | "cart";
}) {
  const rtl = readsRtl(locale);
  const marker = testId === "kids" ? { "data-kids-wrap": "" } : { "data-cart-wrap": "" };
  return (
    <button
      type="button"
      aria-pressed={on}
      {...marker}
      onClick={onToggle}
      className={cn(
        "flex min-h-11 w-full items-center justify-between gap-3 rounded-[18px] bg-bk-surface-alt px-3.5 py-3 font-bk-body text-sm font-semibold leading-normal text-bk-ink",
        rtl ? "flex-row-reverse text-right" : "text-left",
        className,
      )}
    >
      <span data-i18n-field>
        {on ? kidsString("wrapped", locale) : kidsString("wrap", locale)}
        <small className="block text-xs font-normal text-bk-ink-soft">
          {wrapPrice === 0 ? kidsString("wrap_free", locale) : kidsString("wrap_price", locale, { price: priceText(wrapPrice, locale) })}
        </small>
      </span>
      <Switch on={on} />
    </button>
  );
}
