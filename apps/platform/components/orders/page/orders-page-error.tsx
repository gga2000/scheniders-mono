"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useLoadFailureHint } from "@/hooks/use-load-failure-hint";

/**
 * The orders list did not load: says so in plain words (never the raw error)
 * and offers another try, as the dispatch desk does.
 */
export function OrdersPageError({ error, onRetry }: { error: string; onRetry: () => void }) {
    const { t } = useLanguage();
    const failureHint = useLoadFailureHint();
    return (
        <div role="alert" className="bidi-text mx-4 max-w-md rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center dark:border-rose-900 dark:bg-rose-950/40">
            <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-rose-500" aria-hidden="true" />
            <h2 className="text-lg font-bold text-rose-900 dark:text-rose-200">{t("orders.ui.errorTitle")}</h2>
            <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">{failureHint(error).hint}</p>
            <button
                type="button"
                onClick={onRetry}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-900 transition-colors hover:bg-rose-100 dark:border-rose-900 dark:bg-transparent dark:text-rose-200 dark:hover:bg-rose-900/40"
            >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                {t("orders.ui.tryAgain")}
            </button>
        </div>
    );
}
