"use client";

import { Crown, Repeat, ShieldAlert, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";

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
    vip: { tone: "bg-[#ffd29a] text-neutral-900", bar: "bg-[#c9924f]", icon: Crown },
    back: { tone: "bg-neutral-900/[0.06] text-neutral-800", bar: "bg-neutral-900", icon: Repeat },
    risk: { tone: "bg-[#E5243B]/10 text-[#c41d31]", bar: "bg-[#E5243B]", icon: ShieldAlert },
};

/** The Customers page when a shop is running: who buys again, who is VIP, who sends parcels back. Pictures only. */
export function ExampleCustomers() {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="pointer-events-none grid select-none grid-cols-2 gap-3 xl:grid-cols-3" aria-hidden="true" data-testid="example-customers">
            {PEOPLE.map((p, i) => {
                const Icon = TAG[p.tag].icon;
                return (
                    <div key={p.n} className={cn("grid gap-3.5 rounded-3xl bg-[var(--card-bg)] p-5 shadow-[0_24px_50px_-32px_rgba(0,0,0,0.55)]", i === 0 && "fr-drop")}>
                        <div className="flex items-center gap-3">
                            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#15110d] text-lg font-extrabold text-[#ffd29a] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                                {t(`ex.person.${p.n}`).charAt(0)}
                            </span>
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
                            <span className="text-xl font-extrabold tabular-nums text-foreground">{formatIQD(p.spent)}</span>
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
