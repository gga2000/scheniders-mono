"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** Says that blocked customers cannot be marked, with a retry, while the blocked list could not be read. */
export function BlacklistFailedNote({ onRetry, className }: { onRetry: () => void; className?: string }) {
    const { t } = useLanguage();
    return (
        <div
            role="alert"
            className={cn("flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 max-md:rounded-[20px] max-md:py-1 max-md:text-[14px] max-md:leading-snug dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200", className)}
        >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <bdi>{t("orders.blacklist.loadFailed")}</bdi>
            <button type="button" onClick={onRetry} className="ml-auto inline-flex shrink-0 items-center gap-1 font-bold underline max-md:min-h-11 max-md:px-1">
                <RotateCw className="h-3 w-3" />
                {t("orders.ui.tryAgain")}
            </button>
        </div>
    );
}
