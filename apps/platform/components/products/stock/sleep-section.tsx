"use client";

import { Moon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { SleepRow } from "@/lib/products/stock-pulse";
import type { Product } from "@/lib/supabase";
import { SleepRowLine } from "./sleep-row";
import { StockEmpty } from "./stock-empty";

interface SleepSectionProps {
    rows: readonly SleepRow[];
    /** The best sellers a sleeping product can ride with. */
    carriers: readonly Product[];
    /** All the shelf's money at cost, or its pieces for whoever may not see money. */
    total: number;
    asleep: number;
    inMoney: boolean;
    canEdit: boolean;
    money: (iqd: number) => string;
}

/** «فلوس نايمة»: how much of the shelf sleeps, then each product with three ways out. */
export function SleepSection({ rows, carriers, total, asleep, inMoney, canEdit, money }: SleepSectionProps) {
    const { t } = useLanguage();
    if (rows.length === 0) return <StockEmpty icon={Moon} title={t("stockTab.sleep.emptyTitle")} body={t("stockTab.sleep.emptyBody")} />;

    const percent = total > 0 ? Math.min(100, Math.round((asleep / total) * 100)) : 100;
    const uncosted = inMoney ? rows.filter((r) => r.cost === null).length : 0;
    return (
        <section className="overflow-hidden rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)]" data-testid="stock-sleep">
            <div className="px-6 pb-5 pt-5">
                <h2 dir="auto" className="text-left text-lg font-bold text-foreground">
                    {t(inMoney ? "stockTab.sleep.share" : "stockTab.sleep.sharePieces", { percent })}
                </h2>
                <div className="mt-3 flex h-4 gap-0.5" aria-hidden>
                    <span className="rounded-l-md bg-[#d91f36]" style={{ width: `${Math.max(percent, 1)}%` }} />
                    {percent < 100 && <span className="flex-1 rounded-r-md bg-[#1d1715] dark:bg-[#d8cfc4]" />}
                </div>
                <div className="mt-2 flex justify-between text-sm font-semibold text-foreground">
                    <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#d91f36]" aria-hidden />
                        {t("stockTab.sleep.asleep")}
                        {inMoney && <span className="tabular-nums">{money(asleep)}</span>}
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#1d1715] dark:bg-[#d8cfc4]" aria-hidden />
                        {t("stockTab.sleep.awake")}
                        {inMoney && <span className="tabular-nums">{money(Math.max(0, total - asleep))}</span>}
                    </span>
                </div>
                {uncosted > 0 && (
                    <p dir="auto" className="mt-2 text-left text-sm text-muted">
                        {t("stockTab.sleep.uncosted", { products: t("stockTab.products", { count: uncosted }) })}
                    </p>
                )}
            </div>
            <ul className="divide-y divide-[var(--card-border)] border-t border-[var(--card-border)]">
                {rows.map((row) => (
                    <SleepRowLine key={row.product.id} row={row} carriers={carriers} inMoney={inMoney} canEdit={canEdit} money={money} />
                ))}
            </ul>
        </section>
    );
}
