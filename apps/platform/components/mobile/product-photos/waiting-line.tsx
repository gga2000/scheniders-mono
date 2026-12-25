"use client";

import { CloudOff, CloudUpload, TriangleAlert } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useLanguage } from "@/hooks/use-language";
import { connectionState, subscribeConnection } from "@/lib/connection";
import type { PhotoQueue, WaitingPhoto } from "@/lib/product-photos/queue";

/** What has not reached the store yet, and what to do about it. Nothing when all of it has. */
export function WaitingLine({ queue, waiting }: { queue: PhotoQueue; waiting: readonly WaitingPhoto[] }) {
    const { t } = useLanguage();
    const line = useSyncExternalStore(subscribeConnection, connectionState, () => "online" as const);
    const refused = waiting.filter((p) => p.refused);
    const going = waiting.length - refused.length;
    if (waiting.length === 0) return null;

    return (
        <div role="status" className="space-y-2">
            {going > 0 && (
                <p className="flex items-center gap-2.5 rounded-2xl bg-[var(--card-bg)] px-4 py-3 text-sm font-medium leading-relaxed text-foreground">
                    {line === "online" ? <CloudUpload className="h-5 w-5 shrink-0" aria-hidden /> : <CloudOff className="h-5 w-5 shrink-0" aria-hidden />}
                    {line === "online" ? t("photos.waiting", { count: going }) : t("photos.waitingOffline")}
                </p>
            )}
            {refused.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-[var(--card-bg)] py-1.5 pe-1.5 ps-4 text-sm font-medium text-[#c9252f] dark:text-rose-400">
                    <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">{t("photos.refused", { count: refused.length })}</span>
                    <button type="button" onClick={() => void queue.tryAgain()} className="h-11 rounded-xl px-3 font-bold text-foreground active:bg-foreground/5">
                        {t("photos.retry")}
                    </button>
                    <button type="button" onClick={() => refused.forEach((p) => void queue.drop(p.id))} className="h-11 rounded-xl px-3 font-bold active:bg-foreground/5">
                        {t("photos.refusedDrop")}
                    </button>
                </div>
            )}
        </div>
    );
}
