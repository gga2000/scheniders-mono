"use client";

import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** An amount with its currency small beside it, red when it is a loss. */
export function MoneyFigure({ amount, className, plain = false }: { amount: number; className?: string; plain?: boolean }) {
    const { t } = useLanguage();
    const whole = Math.round(amount);
    return (
        <span className={cn("inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums", whole < 0 && !plain && "text-[#C81E32] dark:text-[#F87171]", className)}>
            <span>
                {whole < 0 && "−"}
                {Math.abs(whole).toLocaleString("en-US")}
            </span>
            <span className="font-bold opacity-60 dark:opacity-100 [font-size:max(0.42em,11px)]">{t("offers.bo.iqd")}</span>
        </span>
    );
}
