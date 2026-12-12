"use client";

import { Flame, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/types/order";

/**
 * Importance on the new card: a filled chip at the start of the top-right
 * line, beside the order's other facts and right above the buttons (Ali,
 * round 16, replacing the corner tab that left an empty band over the name).
 * Only «عالي» and «عاجل» show; normal shows nothing.
 */
export function ImportanceChip({ priority }: { priority: Order["priority"] }) {
    const { t } = useLanguage();
    if (priority !== "urgent" && priority !== "high") return null;
    const urgent = priority === "urgent";
    const Icon = urgent ? Flame : Flag;
    return (
        <span
            data-importance-chip={priority}
            className={cn(
                "inline-flex h-6 flex-shrink-0 items-center gap-1 rounded-md px-2 text-[11.5px] font-bold",
                urgent ? "bg-red-600 text-white dark:bg-red-500" : "bg-amber-400 text-amber-950",
            )}
        >
            <Icon className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
            {t(urgent ? "common.urgent" : "common.high")}
        </span>
    );
}
