"use client";

import { useLanguage } from "@/hooks/use-language";
import { OUTCOMES, type ResultCounts } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { OUTCOME_LOOK } from "./outcome-look";

/** How a set of orders ended, as one bar: each part as wide as its share. */
export function OutcomeBar({ counts, className }: { counts: ResultCounts; className?: string }) {
    const { t } = useLanguage();
    const parts = OUTCOMES.filter((o) => counts[o] > 0);
    return (
        <div
            role="img"
            aria-label={OUTCOMES.map((o) => `${t(`offers.res.o.${o}`)} ${counts[o]}`).join("، ")}
            className={cn("flex h-2 w-full gap-[2px]", parts.length === 0 && "rounded-full bg-[var(--card-border)]/60", className)}
        >
            {parts.map((o) => (
                <span
                    key={o}
                    title={`${t(`offers.res.o.${o}`)} ${counts[o].toLocaleString("en-US")}`}
                    className={cn("h-full min-w-[4px] first:rounded-l-full last:rounded-r-full", OUTCOME_LOOK[o].fill)}
                    style={{ flexGrow: counts[o], flexBasis: 0 }}
                />
            ))}
        </div>
    );
}
