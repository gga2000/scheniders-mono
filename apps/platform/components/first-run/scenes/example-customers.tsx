"use client";

import { Crown, Repeat, ShieldAlert, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { TILES } from "./example-data";

interface Person {
    n: 1 | 2 | 3 | 4 | 5 | 6;
    orders: number;
    spent: number;
    /** Delivered share, for the bar. */
    kept: number;
    tag: "vip" | "back" | "risk";
}

const PEOPLE: readonly Person[] = [
    { n: 1, orders: 7, spent: 245000, kept: 1, tag: "vip" },
    { n: 2, orders: 3, spent: 89250, kept: 1, tag: "back" },
    { n: 3, orders: 4, spent: 126000, kept: 0.75, tag: "back" },
    { n: 4, orders: 3, spent: 35000, kept: 0.33, tag: "risk" },
    { n: 5, orders: 5, spent: 148750, kept: 1, tag: "vip" },
    { n: 6, orders: 2, spent: 84000, kept: 1, tag: "back" },
];

const TAG: Record<Person["tag"], { tone: string; bar: string; icon: LucideIcon }> = {
    vip: { tone: "bg-amber-50 text-amber-700", bar: "bg-amber-500", icon: Crown },
    back: { tone: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500", icon: Repeat },
    risk: { tone: "bg-red-50 text-red-700", bar: "bg-red-500", icon: ShieldAlert },
};

/** The Customers page when a shop is running: who buys again, who is VIP, who sends parcels back. Pictures only. */
export function ExampleCustomers({ count = 6 }: { count?: number }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="pointer-events-none grid select-none grid-cols-2 gap-3 xl:grid-cols-3" aria-hidden="true" data-testid="example-customers">
            {PEOPLE.slice(0, count).map((p, i) => {
                const Icon = TAG[p.tag].icon;
                return (
                    <div key={p.n} className={cn("grid gap-3 rounded-2xl bg-[var(--card-bg)] p-4", i === 0 && "fr-drop")}>
                        <div className="flex items-center gap-3">
                            <span className={cn("h-11 w-11 shrink-0 rounded-full", TILES[p.n - 1])} />
                            <span className="grid min-w-0 flex-1 justify-items-start">
                                <span dir={dir} className="truncate text-base font-bold text-foreground">{t(`ex.person.${p.n}`)}</span>
                                <span dir={dir} className="text-xs text-muted-foreground">{t(`ex.city.${p.n}`)}</span>
                            </span>
                            <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold", TAG[p.tag].tone)}>
                                <Icon className="h-3.5 w-3.5" />
                                <span dir={dir}>{t(`ex.tag.${p.tag}`)}</span>
                            </span>
                        </div>
                        <div className="flex items-end justify-between">
                            <span dir={dir} className="text-sm font-semibold text-muted-foreground">{t("ex.orders", { count: p.orders })}</span>
                            <span className="text-lg font-extrabold tabular-nums text-foreground">{formatIQD(p.spent)}</span>
                        </div>
                        <span className="h-1.5 overflow-hidden rounded-full bg-[var(--background)]">
                            <span className={cn("block h-full rounded-full", TAG[p.tag].bar)} style={{ width: `${Math.max(8, p.kept * 100)}%` }} />
                        </span>
                    </div>
                );
            })}
        </div>
    );
}
