"use client";

import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "./primitives";
import { QuantityNumber } from "./quantity-number";
import { cn, PRESSABLE } from "./utils";

export const STEPPER_STRINGS = {
  decrease: { en: "Decrease quantity", ar: "تقليل الكمية", ku: "کەمکردنەوەی بڕ" },
  increase: { en: "Increase quantity", ar: "زيادة الكمية", ku: "زیادکردنی بڕ" },
  quantity: { en: "Quantity", ar: "الكمية", ku: "بڕ" },
} satisfies Record<string, I18nString>;

/** How many of one piece, in the soft style: − on the left and + on the right in every language. */
export function SoftStepper({ value, min = 0, max = Infinity, onChange, locale, className }: {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  locale: LocaleCode;
  className?: string;
}) {
  const step = (by: 1 | -1) => {
    const off = by < 0 ? value <= min : value >= max;
    return (
      <button
        type="button"
        onClick={() => onChange(value + by)}
        disabled={off}
        aria-label={resolveI18n(STEPPER_STRINGS[by < 0 ? "decrease" : "increase"], locale)}
        className={cn("flex min-h-11 min-w-11 items-center justify-center text-bk-ink", PRESSABLE, off && "opacity-35")}
      >
        <MaterialIcon name={by < 0 ? "remove" : "add"} className="text-base" />
      </button>
    );
  };
  return (
    <div
      role="group"
      aria-label={resolveI18n(STEPPER_STRINGS.quantity, locale)}
      className={cn("flex items-center rounded-bk-input border-bk border-bk-divider bg-bk-surface", className)}
    >
      {step(-1)}
      <span aria-live="polite" className="min-w-7 text-center font-bk-display text-sm font-black tabular-nums text-bk-ink">
        <QuantityNumber value={value} />
      </span>
      {step(1)}
    </div>
  );
}
