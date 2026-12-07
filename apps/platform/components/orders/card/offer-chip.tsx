"use client";

import { Sparkles } from "lucide-react";
import { hasOfferLine } from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";

/** Marks an order that took an offer (an order-form add-on, the offer after
 *  the order, its last chance, or one added while confirming). */
export function OfferChip({ items, className }: { items: unknown; className?: string }) {
    const { t } = useLanguage();
    if (!hasOfferLine(items)) return null;
    return (
        <span
            title={t("orders.offer.chipTip")}
            data-testid="order-offer-chip"
            className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold",
                "bg-[#121212] text-[#EFFF00] border-[#121212] dark:bg-[#EFFF00]/15 dark:text-[#EFFF00] dark:border-[#EFFF00]/30",
                className,
            )}
        >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            {t("orders.offer.chip")}
        </span>
    );
}
