"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/**
 * In the place of a list that could not be read: says so, with a retry. An empty
 * list there would tell the merchant they have nothing, which is not known.
 */
export function ReadFailed({ onRetry, className }: { onRetry: () => void; className?: string }) {
    const { t } = useLanguage();
    return (
        <div role="alert" className={cn("flex flex-col items-center justify-center gap-2 px-4 py-8 text-center", className)}>
            <AlertTriangle className="h-5 w-5 text-rose-500/70" aria-hidden />
            <p className="text-sm text-muted-foreground">
                <bdi>{t("common.loadFailedTitle")}</bdi>
            </p>
            <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-foreground hover:bg-[var(--background)]"
            >
                <RotateCw className="h-3.5 w-3.5" aria-hidden /> {t("orders.ui.tryAgain")}
            </button>
        </div>
    );
}
