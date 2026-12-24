"use client";

import { useLanguage } from "@/hooks/use-language";
import type { AfterSaleChoice, AfterSaleChoiceId } from "@/lib/after-sale/amount-choices";
import { cn, formatIQD } from "@/lib/utils";

const CHOICE_TEXT: Record<AfterSaleChoiceId, string> = {
    all: "afterSaleChoice.all",
    "less-fee": "afterSaleChoice.lessFee",
    "first-price": "afterSaleChoice.firstPrice",
    "difference-only": "afterSaleChoice.differenceOnly",
    "pays-difference": "afterSaleChoice.paysDifference",
    "fee-only": "afterSaleChoice.feeOnly",
    free: "afterSaleChoice.free",
};

const PICKED = {
    refund: "border-rose-500 bg-rose-50 dark:bg-rose-500/10",
    replacement: "border-violet-500 bg-violet-50 dark:bg-violet-500/10",
};

/** Ready amounts for a refund or a swap: press one and the total follows. */
export function AfterSaleChoices({ label, choices, picked, onPick, tone }: {
    label: string;
    choices: AfterSaleChoice[];
    /** The amount and fee as they stand; an amount typed by hand may match none. */
    picked: { amount: number; chargeFee: boolean };
    onPick: (choice: AfterSaleChoice) => void;
    tone: keyof typeof PICKED;
}) {
    const { t } = useLanguage();
    if (choices.length < 2) return null;
    return (
        <div role="group" aria-label={label} data-after-sale-choices="" className="mb-3 grid grid-cols-2 gap-2">
            {choices.map((choice) => {
                const on = choice.amount === picked.amount && choice.chargeFee === picked.chargeFee;
                return (
                    <button
                        key={choice.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onPick(choice)}
                        className={cn(
                            "flex min-h-11 flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-start transition-colors",
                            on ? PICKED[tone] : "border-(--card-border) bg-(--card-bg) hover:border-foreground/30",
                        )}
                    >
                        <span className={cn("text-xs", on ? "font-semibold text-foreground" : "text-muted")}>{t(CHOICE_TEXT[choice.id])}</span>
                        <span className="text-sm font-bold tabular-nums text-foreground">{formatIQD(choice.amount)}</span>
                    </button>
                );
            })}
        </div>
    );
}
