"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatIQD } from "@/lib/utils";

/** How far a typical one-piece order is from the order-total condition:
 *  the line the shopper's cart fills as they add pieces. */
export function BasketPreview({ threshold, typical }: { threshold: number | null; typical: number | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (!threshold || !typical) return null;
    const met = typical >= threshold;
    const fill = Math.min(100, (typical / threshold) * 100);
    return (
        <div className="flex flex-col gap-2" data-testid="ob-basket-preview">
            <div className="relative h-2 overflow-hidden rounded-full bg-[var(--card-border)]">
                <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--ink)] transition-[width] duration-300 dark:bg-[#EFFF00]" style={{ width: `${fill}%` }} />
                {!met && <span className="absolute inset-y-0 right-0 w-1.5 rounded-full bg-[#EFFF00]" aria-hidden="true" />}
            </div>
            <p className="text-left text-xs leading-5 text-muted" dir={dir}>
                {met ? t("ob.cond.previewMet", { price: formatIQD(typical) }) : t("ob.cond.preview", { price: formatIQD(typical), left: formatIQD(threshold - typical) })}
            </p>
        </div>
    );
}
