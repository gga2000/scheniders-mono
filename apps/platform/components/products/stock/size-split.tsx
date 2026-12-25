"use client";

import { useLanguage } from "@/hooks/use-language";
import type { BuyUnit } from "@/lib/products/buy-plan";
import { cn, formatCount } from "@/lib/utils";
import { QuantityStepper } from "./quantity-stepper";
import { useStockWords } from "./use-stock-words";

interface SizeSplitProps {
    units: readonly BuyUnit[];
    pieces: readonly number[];
    onChange: (pieces: number[]) => void;
}

/** The sizes of one product side by side: how fast each sells, when it runs out, and how many of it to buy. */
export function SizeSplit({ units, pieces, onChange }: SizeSplitProps) {
    const { t } = useLanguage();
    const words = useStockWords();
    const first = Math.min(...units.map((u) => u.daysLeft ?? Infinity));
    // Marked only when it means something: one size ends before the others.
    const single = units.filter((u) => u.daysLeft === first).length === 1;
    const most = Math.max(...units.map((u) => u.rate), 0);
    return (
        <ul className="flex flex-wrap gap-2" data-testid="stock-size-split">
            {units.map((u, i) => {
                const ends = single && u.daysLeft === first;
                return (
                    <li
                        key={u.variantId ?? i}
                        className={cn("flex w-[142px] flex-col gap-2 rounded-2xl border p-3", ends ? "border-[#d91f36]" : "border-[var(--card-border)]")}
                        title={ends ? t("stockTab.order.first") : undefined}
                    >
                        <span className="flex items-baseline justify-between gap-2">
                            <bdi className="truncate text-lg font-bold leading-none text-foreground">{u.name}</bdi>
                            <span className="shrink-0 text-xs text-muted">{t("stockTab.order.have", { n: formatCount(Math.max(0, u.have)) })}</span>
                        </span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-[var(--card-border)]/60" aria-hidden>
                            <span className="block h-full rounded-full bg-[#1d1715] dark:bg-[#d8cfc4]" style={{ width: `${most > 0 ? (u.rate / most) * 100 : 0}%` }} />
                        </span>
                        <span dir="auto" className={cn("text-left text-xs", ends ? "font-bold text-[#C81E32] dark:text-[#F87171]" : "text-muted")}>
                            {words.left(u.daysLeft, u.have + u.coming)}
                        </span>
                        <QuantityStepper
                            small
                            value={pieces[i] ?? 0}
                            label={t("stockTab.order.qty", { name: u.name ?? "" })}
                            onChange={(n) => onChange(units.map((_, at) => (at === i ? n : (pieces[at] ?? 0))))}
                        />
                    </li>
                );
            })}
        </ul>
    );
}
