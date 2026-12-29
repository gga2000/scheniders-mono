"use client";

import { Tooltip } from "@/components/ui/tooltip";
import { useLanguage } from "@/hooks/use-language";
import { LOSS_COLORS, type ExitMonth } from "@/lib/products/stock-exits";
import { cn, formatCount } from "@/lib/utils";

interface ExitMonthRowProps {
    month: ExitMonth;
    label: string;
    /** The most pieces that left in one month: every bar is measured against it. */
    most: number;
    active: boolean;
    onPick: () => void;
    /** What the lost ones cost, already written; null for whoever may not see it. */
    cost: string | null;
}

/** One month as one bar: what was sold, then a slice for every way pieces were lost. */
export function ExitMonthRow({ month, label, most, active, onPick, cost }: ExitMonthRowProps) {
    const { t } = useLanguage();
    const width = (pieces: number) => `${most > 0 ? (pieces / most) * 100 : 0}%`;
    const parts = [
        { key: "sold", pieces: month.sold, color: null },
        ...month.losses.map((l) => ({ key: l.kind, pieces: l.pieces, color: LOSS_COLORS[l.kind] })),
    ].filter((p) => p.pieces > 0);
    return (
        <li>
            <button
                type="button"
                aria-pressed={active}
                onClick={onPick}
                data-testid="stock-exit-month"
                className={cn(
                    "grid w-full grid-cols-[120px_minmax(0,1fr)_180px] items-center gap-x-5 rounded-2xl px-4 py-3 text-left transition-colors",
                    active ? "bg-[var(--card-border)]/50" : "hover:bg-[var(--card-border)]/25",
                )}
            >
                <span dir="auto" className="truncate text-left text-base font-bold text-foreground">
                    {label}
                </span>
                <Tooltip
                    side="bottom"
                    className="flex w-full"
                    contentClassName="w-max rounded-xl bg-[var(--ink)] px-3 py-2 text-xs text-white shadow-lg dark:ring-1 dark:ring-white/10"
                    content={
                        <span className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1">
                            {parts.map((p) => (
                                <span key={p.key} className="contents">
                                    <span className="h-2 w-2 rounded-full" style={{ background: p.color ?? "#d8cfc4" }} />
                                    <span>{t(`stockTab.exits.kind.${p.key}`)}</span>
                                    <span className="text-left font-bold tabular-nums">{formatCount(p.pieces)}</span>
                                </span>
                            ))}
                        </span>
                    }
                >
                    <span className="flex h-6 w-full items-stretch gap-0.5 overflow-hidden rounded-md">
                        {parts.map((p) => (
                            <span
                                key={p.key}
                                // A lost piece beside hundreds sold still has to be seen.
                                style={{ width: width(p.pieces), minWidth: 6, ...(p.color ? { background: p.color, flexShrink: 0 } : {}) }}
                                className={cn("block last:rounded-r-md", !p.color && "bg-[#1d1715] dark:bg-[#d8cfc4]")}
                            />
                        ))}
                    </span>
                </Tooltip>
                <span className="text-left">
                    <span className={cn("block text-base font-bold", month.lost > 0 ? "text-foreground" : "text-muted")}>
                        {month.lost > 0 ? t("stockTab.exits.lost", { n: t("stockTab.pieces", { count: month.lost }) }) : t("stockTab.exits.nothingLost")}
                    </span>
                    {cost && <span className="block text-sm tabular-nums text-muted">{cost}</span>}
                </span>
            </button>
        </li>
    );
}
