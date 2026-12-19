"use client";

import { Check } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { PRICES_WALK, PRICES_WALK_PLACES, type PricesWalkPart } from "@/lib/merchant-guide/prices-walk";
import { cn } from "@/lib/utils";

/**
 * Inside the coach card on the delivery prices: the three clicks with a tick
 * on each one done, the current one lit, the way the first product shows its
 * fields (GuideProductWalk).
 */
export function GuidePricesWalk({ part, filled }: { part: PricesWalkPart | "done"; filled: Record<PricesWalkPart, boolean> }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <ol dir={dir} className="flex flex-wrap gap-1" aria-label={t("guide.tour.stop.deliveryRates")} data-testid="merchant-guide-prices-walk">
            {PRICES_WALK.map((id) => {
                const now = id === part;
                return (
                    <li
                        key={id}
                        aria-current={now ? "step" : undefined}
                        className={cn(
                            "inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-xs font-semibold",
                            now ? "bg-[#E5243B] text-white" : filled[id] ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-neutral-400",
                        )}
                    >
                        {filled[id] && !now && <Check className="h-3 w-3" aria-hidden="true" />}
                        {t(PRICES_WALK_PLACES[id].labelKey)}
                    </li>
                );
            })}
        </ol>
    );
}
