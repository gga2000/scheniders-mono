"use client";

import { useMemo, useState } from "react";
import { Box, CheckCircle2, ShoppingCart } from "lucide-react";
import type { Product } from "@/lib/supabase";
import { cn, formatCount } from "@/lib/utils";
import { supplyReorderState, supplyTone, type SupplyTone } from "@/lib/utils/supply-reorder";
import type { DraftPoRef } from "@/hooks/use-draft-pos-by-supply";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { stockoutEtaFrom } from "./stockout-eta-badge";

/** Rows shown before «اعرض الباقي». */
const FIRST_ROWS = 5;
/** The days bar is full at this many lead times of stock. */
const FULL_AT_LEAD_TIMES = 3;

const TONE: Record<SupplyTone, { text: string; bar: string }> = {
    out: { text: "text-rose-700 dark:text-rose-300", bar: "bg-rose-500" },
    critical: { text: "text-rose-700 dark:text-rose-300", bar: "bg-rose-500" },
    low: { text: "text-amber-700 dark:text-amber-300", bar: "bg-amber-500" },
    ok: { text: "text-foreground", bar: "bg-emerald-500" },
};

interface OrderTodayCardProps {
    supplies: Product[];
    /** Supplies the shared reorder rule says still need a PO (not snoozed, not on order). */
    needsOrderIds: ReadonlySet<string>;
    draftBySupply?: ReadonlyMap<string, DraftPoRef>;
    onOpenSupply: (supply: Product) => void;
    /** Opens the order list with every supply and quantity filled in. */
    onOrder: () => void;
}

/** Out now first (even with no usage to count days from), then by days left. */
const soonest = (row: { tone: SupplyTone; days: number | null }): number => (row.tone === "out" ? -1 : (row.days ?? Infinity));

/**
 * The first thing on Supplies: what to buy today, soonest to run out first,
 * with the days each one has left, and one button that orders them all.
 */
export function OrderTodayCard({ supplies, needsOrderIds, draftBySupply, onOpenSupply, onOrder }: OrderTodayCardProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [showAll, setShowAll] = useState(false);

    const rows = useMemo(
        () =>
            supplies
                .filter((s) => needsOrderIds.has(s.id))
                .map((supply) => ({
                    supply,
                    days: stockoutEtaFrom({ stock: supply.stock_quantity ?? 0, reserved: supply.reserved_quantity ?? 0, timesSold30d: supply.times_sold_30d ?? 0 }),
                    tone: supplyTone(supply, 0),
                    state: supplyReorderState(supply, 0),
                    draft: draftBySupply?.get(supply.id),
                }))
                .sort((a, b) => soonest(a) - soonest(b)),
        [supplies, needsOrderIds, draftBySupply],
    );

    if (rows.length === 0) {
        return (
            <section className="flex items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-4" data-testid="supplies-order-today-clear">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden />
                <p dir={textDir} className="text-left text-sm font-medium text-foreground">
                    {t("supplies.ot.none")}
                </p>
            </section>
        );
    }

    const shown = showAll ? rows : rows.slice(0, FIRST_ROWS);
    return (
        <section aria-labelledby="supplies-order-today" className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5" data-testid="supplies-order-today">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="supplies-order-today" className="flex items-center gap-2.5 text-lg font-bold text-foreground">
                    <ShoppingCart className="h-5 w-5 shrink-0" aria-hidden />
                    {t("supplies.ot.title")}
                </h2>
                <button type="button" onClick={onOrder} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#EFFF00] px-5 text-sm font-bold text-[#121212] ring-1 ring-[#121212]/15 transition-[filter] hover:brightness-95">
                    <ShoppingCart className="h-4 w-4" aria-hidden />
                    {t(rows.length === 1 ? "supplies.ot.single" : "supplies.ot.all", { count: rows.length })}
                </button>
            </div>
            <ul className="mt-3 divide-y divide-[var(--card-border)]">
                {shown.map(({ supply, days, tone, state, draft }) => {
                    const share = days === null ? 0 : Math.min(1, days / (state.leadTimeDays * FULL_AT_LEAD_TIMES));
                    return (
                        <li key={supply.id}>
                            <button
                                type="button"
                                onClick={() => onOpenSupply(supply)}
                                className="grid w-full grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-[var(--background)] md:grid-cols-[40px_minmax(0,1.2fr)_minmax(0,1fr)_120px]"
                            >
                                <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg bg-[var(--background)] ring-1 ring-[var(--card-border)]">
                                    {supply.image_url ? (
                                        <img src={supply.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                                    ) : (
                                        <Box className="h-5 w-5 text-muted" aria-hidden />
                                    )}
                                </span>
                                <span className="min-w-0">
                                    <span dir="auto" className="block truncate text-left text-sm font-semibold text-foreground">{supply.name}</span>
                                    <span dir={textDir} className="block truncate text-left text-xs text-muted">
                                        {t("supplies.ot.stock", { n: formatCount(supply.stock_quantity ?? 0) })}
                                        {draft && ` · ${t("supplies.ot.onDraft", { number: `\u2068${draft.number}\u2069` })}`}
                                    </span>
                                </span>
                                <span aria-hidden className="hidden h-2 overflow-hidden rounded-full bg-[var(--background)] ring-1 ring-inset ring-[var(--card-border)] md:block">
                                    <span className={cn("block h-full rounded-full", TONE[tone].bar)} style={{ width: `${Math.max(share * 100, days === 0 ? 0 : 3)}%` }} />
                                </span>
                                <span dir={textDir} className={cn("text-right text-sm font-bold tabular-nums", TONE[tone].text)}>
                                    {tone === "out"
                                        ? t("supplies.ot.out")
                                        : days === null
                                          ? t("supplies.ot.atPoint")
                                          : t("supplies.sp.leadDays", { count: days })}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            {rows.length > FIRST_ROWS && (
                <button
                    type="button"
                    onClick={() => setShowAll((on) => !on)}
                    aria-expanded={showAll}
                    className="mt-2 rounded-lg px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground"
                >
                    {showAll ? t("supplies.ot.less") : t("supplies.ot.more", { count: rows.length - FIRST_ROWS })}
                </button>
            )}
        </section>
    );
}
