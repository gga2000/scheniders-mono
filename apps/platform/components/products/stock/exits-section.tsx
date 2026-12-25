"use client";

import { useMemo, useState } from "react";
import { PackageOpen } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useStockExitLines } from "@/hooks/use-stock-exits";
import { LOSS_COLORS, LOSS_KINDS, monthLabel, type ExitLine, type ExitMonth } from "@/lib/products/stock-exits";
import type { Product } from "@/lib/supabase";
import { cn, formatCount } from "@/lib/utils";
import { ExitLineRow } from "./exit-line";
import { ExitMonthRow } from "./exit-month-row";
import { StockEmpty } from "./stock-empty";
import { StockError } from "./stock-error";

interface ExitsSectionProps {
    /** The newest first; at least one. */
    months: readonly ExitMonth[];
    /** The shop's products, for how each is sold: «10 كغم», not 40 pieces. */
    products: readonly Product[];
    now: number;
    /** Money as it may be shown; null for whoever may not see it. */
    money: (iqd: number) => string | null;
}

/** «وين راحت القطع»: a bar a month, and for the month picked, every piece that left without a sale. */
export function ExitsSection({ months, products, now, money }: ExitsSectionProps) {
    const { t, language } = useLanguage();
    const [picked, setPicked] = useState<string | null>(null);
    if (months.length === 0) return <StockEmpty icon={PackageOpen} title={t("stockTab.exits.emptyTitle")} body={t("stockTab.exits.emptyBody")} />;

    // The newest month that lost something: an empty list says nothing on opening.
    const month = months.find((m) => m.month === picked) ?? months.find((m) => m.lost > 0) ?? months[0];
    const most = Math.max(...months.map((m) => m.sold + m.lost));
    const shown = LOSS_KINDS.filter((k) => months.some((m) => m.losses.some((l) => l.kind === k)));
    return (
        <div className="flex flex-col gap-4" data-testid="stock-exits">
            <section className="rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] px-2 pb-3 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pb-3">
                    <h2 className="text-lg font-bold text-foreground">{t("stockTab.exits.heading")}</h2>
                    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-foreground">
                        <li className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#1d1715] dark:bg-[#d8cfc4]" aria-hidden />
                            {t("stockTab.exits.kind.sold")}
                        </li>
                        {shown.map((k) => (
                            <li key={k} className="flex items-center gap-1.5">
                                <span className="h-2.5 w-2.5 rounded-full" style={{ background: LOSS_COLORS[k] }} aria-hidden />
                                {t(`stockTab.exits.kind.${k}`)}
                            </li>
                        ))}
                    </ul>
                </div>
                <ul>
                    {months.map((m) => (
                        <ExitMonthRow
                            key={m.month}
                            month={m}
                            label={monthLabel(m.month, now, language)}
                            most={most}
                            active={m === month}
                            onPick={() => setPicked(m.month)}
                            cost={m.lostCost === null ? null : money(m.lostCost)}
                        />
                    ))}
                </ul>
            </section>
            <ExitLines key={month.month} month={month} products={products} label={monthLabel(month.month, now, language)} money={money} />
        </div>
    );
}

function ExitLines({ month, products, label, money }: Pick<ExitsSectionProps, "products" | "money"> & { month: ExitMonth; label: string }) {
    const { t } = useLanguage();
    const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const [kind, setKind] = useState<ExitLine["kind"] | null>(null);
    const lines = useStockExitLines(month.month);
    if (lines.isError) return <StockError onRetry={() => void lines.refetch()} />;

    const all = lines.data ?? [];
    const kinds = [...LOSS_KINDS, "found" as const].map((k) => ({ kind: k, pieces: all.filter((l) => l.kind === k).reduce((n, l) => n + l.pieces, 0) })).filter((k) => k.pieces > 0);
    const chips: Array<{ kind: ExitLine["kind"] | null; label: string; pieces: number | null }> = [
        { kind: null, label: t("stockTab.exits.all"), pieces: null },
        ...kinds.map((k) => ({ kind: k.kind, label: t(`stockTab.exits.kind.${k.kind}`), pieces: k.pieces })),
    ];
    return (
        <section className="overflow-hidden rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)]" aria-busy={lines.isPending}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <h2 dir="auto" className="text-left text-lg font-bold text-foreground">
                    {t("stockTab.exits.lines", { month: label })}
                    {month.uncosted > 0 && <span className="ml-3 text-sm font-semibold text-muted">{t("stockTab.exits.uncosted", { n: t("stockTab.pieces", { count: month.uncosted }) })}</span>}
                </h2>
                {kinds.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                        {chips.map((c) => (
                            <button
                                key={c.kind ?? "all"}
                                type="button"
                                aria-pressed={kind === c.kind}
                                onClick={() => setKind(c.kind)}
                                className={cn(
                                    "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold",
                                    kind === c.kind ? "bg-[var(--ink)] text-white dark:bg-white dark:text-[#121212]" : "border border-[var(--card-border)] text-foreground hover:border-[var(--ink)] dark:hover:border-white/50",
                                )}
                            >
                                {c.label}
                                {c.pieces !== null && <span className="tabular-nums opacity-70">{formatCount(c.pieces)}</span>}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            {lines.isPending ? (
                <div className="flex flex-col gap-3 px-6 pb-6">
                    {[0, 1, 2].map((i) => (
                        <span key={i} className="h-12 animate-pulse rounded-xl bg-[var(--card-border)]/50" />
                    ))}
                </div>
            ) : all.length === 0 ? (
                <p dir="auto" className="border-t border-[var(--card-border)] px-6 py-8 text-center text-base font-semibold text-muted">
                    {t("stockTab.exits.clean", { month: label })}
                </p>
            ) : (
                <ul className="divide-y divide-[var(--card-border)] border-t border-[var(--card-border)]">
                    {all
                        .filter((l) => kind === null || l.kind === kind)
                        .map((l, i) => (
                            // Two movements of one product can share a moment; the list never reorders.
                            <ExitLineRow
                                key={`${l.at}-${l.product_id}-${i}`}
                                line={l}
                                product={byId.get(l.product_id)}
                                // What the count found is not a loss: no money beside it.
                                cost={l.cost === null || l.kind === "found" ? null : money(l.cost)}
                            />
                        ))}
                </ul>
            )}
        </section>
    );
}
