"use client";

import { Flame, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/types/order";

/**
 * Importance on the new card (Ali, 2026-12-07): no chip in the tag rows but a
 * piece of the card's own top-left corner, clipped by the card's radius so it
 * reads as part of the card. Only «عالي» and «عاجل» show (2% of orders over
 * 60 days); normal shows nothing.
 */
export function ImportanceCorner({ priority }: { priority: Order["priority"] }) {
    const { t } = useLanguage();
    if (priority !== "urgent" && priority !== "high") return null;
    const urgent = priority === "urgent";
    const Icon = urgent ? Flame : Flag;
    return (
        <span
            data-importance-corner={priority}
            className={cn(
                "pointer-events-none absolute left-0 top-0 z-20 inline-flex h-[22px] items-center gap-1 rounded-br-xl pl-3.5 pr-2.5 text-[11px] font-bold",
                "shadow-[2px_2px_0_var(--card-bg)]",
                urgent ? "bg-red-600 text-white dark:bg-red-500" : "bg-amber-400 text-amber-950 dark:bg-amber-400",
            )}
        >
            <Icon className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
            {t(urgent ? "common.urgent" : "common.high")}
        </span>
    );
}
