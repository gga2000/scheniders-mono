"use client";

import { Minus, Plus } from "lucide-react";
import { unitName, type SoldBy } from "@scheniders/shared";
import { AmountInput } from "@/components/products/amount-input";
import { useLanguage } from "@/hooks/use-language";
import { cn, parseWholeNumber } from "@/lib/utils";

interface QuantityStepperProps {
    value: number;
    onChange: (value: number) => void;
    label: string;
    small?: boolean;
    /** Sold by the kilo: typed and read as kilos, one smallest amount a press. */
    by?: SoldBy | null;
}

const MOST = 99_999;

/** How many to buy: type it, or one less, one more. */
export function QuantityStepper({ value, onChange, label, small = false, by = null }: QuantityStepperProps) {
    const { t, language } = useLanguage();
    const set = (next: number) => onChange(Math.min(MOST, Math.max(0, next)));
    const button = cn("grid shrink-0 place-items-center text-foreground hover:bg-[var(--card-border)]/50 disabled:opacity-30", small ? "h-9 w-8" : "h-11 w-10");
    const box = cn("bg-transparent text-center font-bold tabular-nums text-foreground outline-none", small ? "h-9 w-11 text-base" : "h-11 w-14 text-lg");
    return (
        <span className="inline-flex shrink-0 items-center overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] focus-within:border-[var(--ink)] dark:focus-within:border-white/60">
            <button type="button" className={button} disabled={value <= 0} onClick={() => set(value - 1)} aria-label={t("stockTab.order.less")}>
                <Minus className="h-3.5 w-3.5" aria-hidden />
            </button>
            {by ? (
                <label className="flex items-center gap-1">
                    <AmountInput steps={value} step={by.step} onSteps={set} placeholder="0" aria-label={label} className={box} />
                    <span className="text-sm text-muted">{unitName(by.unit, language === "ar" ? "ar" : "en")}</span>
                </label>
            ) : (
                <input
                    inputMode="numeric"
                    value={value}
                    onChange={(e) => set(parseWholeNumber(e.target.value) ?? 0)}
                    onFocus={(e) => e.target.select()}
                    aria-label={label}
                    className={box}
                />
            )}
            <button type="button" className={button} onClick={() => set(value + 1)} aria-label={t("stockTab.order.more")}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
            </button>
        </span>
    );
}
