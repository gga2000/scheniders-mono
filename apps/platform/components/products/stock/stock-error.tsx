"use client";

import { RefreshCw } from "lucide-react";
import { QUIET_BTN } from "@/components/offers/offers-ui";
import { useLanguage } from "@/hooks/use-language";

/** The numbers did not come: say it, and one button to ask again. */
export function StockError({ onRetry }: { onRetry: () => void }) {
    const { t } = useLanguage();
    return (
        <div className="flex flex-col items-center gap-4 rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-14">
            <p dir="auto" className="text-lg font-bold text-foreground">
                {t("stockTab.failed")}
            </p>
            <button type="button" onClick={onRetry} className={QUIET_BTN}>
                <RefreshCw className="h-4 w-4" aria-hidden />
                {t("stockTab.retry")}
            </button>
        </div>
    );
}
