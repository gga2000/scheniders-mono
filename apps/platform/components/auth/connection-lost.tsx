"use client";

import { RotateCw, WifiOff } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/**
 * Shown in place of the page when the server could not be asked who the user
 * is and this device remembers nothing about them. It replaces the "no
 * account" and "no permission" screens a dropped line used to end on.
 */
export function ConnectionLost({ retrying, onRetry }: { retrying: boolean; onRetry: () => void }) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    return (
        <div role="status" className="flex min-h-[70vh] items-center justify-center p-6">
            <div className="w-full max-w-md rounded-3xl border border-border bg-[var(--card-bg)] p-8 text-center shadow-sm">
                <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--pastel-yellow)] text-black">
                    <WifiOff className="h-6 w-6" aria-hidden="true" />
                </span>
                <h1 className="mb-2 text-xl font-bold text-foreground">{t("connection.screen.title")}</h1>
                <p dir={textDir} className="mb-6 text-sm leading-relaxed text-muted-foreground">{t("connection.screen.body")}</p>
                <button
                    type="button"
                    onClick={onRetry}
                    disabled={retrying}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-foreground px-6 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                    <RotateCw className={retrying ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" />
                    {retrying ? t("connection.screen.trying") : t("connection.screen.retry")}
                </button>
            </div>
        </div>
    );
}
