"use client";

import { useLanguage } from "@/hooks/use-language";
import { OUTCOMES, type ResultCounts } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { OUTCOME_LOOK } from "./outcome-look";

/** The four ways an order ends, a tinted tile each: how many, and their share. */
export function OutcomeTiles({ counts, testIds = false }: { counts: ResultCounts; testIds?: boolean }) {
    const { t } = useLanguage();
    return (
        <dl className="grid flex-1 grid-cols-2 gap-2.5">
            {OUTCOMES.map((o) => {
                const { icon: Icon, tint, ink } = OUTCOME_LOOK[o];
                const share = counts.orders > 0 ? Math.round((counts[o] / counts.orders) * 100) : 0;
                return (
                    <div key={o} className={cn("flex min-w-0 items-center justify-between gap-2 rounded-2xl px-4 py-3", counts[o] > 0 ? tint : "bg-[var(--background-soft)]")}>
                        <dt className={cn("flex min-w-0 flex-col gap-1 text-sm font-bold", counts[o] > 0 ? ink : "text-muted")}>
                            <span className="flex items-center gap-1.5">
                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span className="truncate">{t(`offers.res.o.${o}`)}</span>
                            </span>
                            <span className="text-left text-xs font-semibold tabular-nums">{share}%</span>
                        </dt>
                        <dd className="text-[32px] font-black leading-none tracking-[-0.03em] tabular-nums text-foreground" data-testid={testIds ? `offer-results-${o}` : undefined}>
                            {counts[o].toLocaleString("en-US")}
                        </dd>
                    </div>
                );
            })}
        </dl>
    );
}
