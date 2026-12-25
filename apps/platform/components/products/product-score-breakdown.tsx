"use client";

import { useLanguage } from "@/hooks/use-language";
import type { ProductScore } from "@/lib/utils/product-scoring";
import { cn } from "@/lib/utils";

/** Each of the four parts of the score is out of this. */
const PART_MAX = 25;

function barColor(value: number): string {
    if (value > 15) return "bg-emerald-500";
    if (value > 8) return "bg-amber-500";
    return "bg-rose-500";
}

/** The product's score out of 100 and the four parts it is made of. */
export function ProductScoreBreakdown({ score }: { score: ProductScore }) {
    const { t } = useLanguage();
    const parts = [
        { label: t("products.health.margin"), value: score.components.marginScore },
        { label: t("products.health.velocity"), value: score.components.velocityScore },
        { label: t("products.health.turnover"), value: score.components.turnoverScore },
        { label: t("products.health.supply"), value: score.components.supplyScore },
    ];
    return (
        <div className="w-56">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-foreground">
                <span>{t("products.health.score")}</span>
                <span className="tabular-nums">{score.numericScore}/100</span>
            </div>
            <div className="flex flex-col gap-1.5">
                {parts.map(({ label, value }) => (
                    <div key={label} className="flex items-center gap-2">
                        <span className="w-20 shrink-0 truncate text-xs text-foreground">{label}</span>
                        <span className="w-10 shrink-0 text-right text-xs font-medium tabular-nums text-foreground">
                            {value}/{PART_MAX}
                        </span>
                        <div className="h-1 flex-1 rounded-full bg-foreground/10">
                            <div className={cn("h-1 rounded-full", barColor(value))} style={{ width: `${(value / PART_MAX) * 100}%` }} />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
