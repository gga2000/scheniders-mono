"use client";

import { BellRing, Loader2 } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import type { NotificationPushState } from "@/hooks/use-notification-push";
import { usePushOffer } from "@/hooks/use-push-offer";
import { cn } from "@/lib/utils";

/** The top line of the computer's bell for someone who gets no pop-ups yet. One click asks the browser. */
export function PushTurnOnLine({ push }: { push: NotificationPushState }) {
    const { t } = useLanguage();
    const offer = usePushOffer(push);
    if (!offer) return null;
    const { moved, later } = offer;

    return (
        <div
            data-testid="push-turn-on"
            className={cn(
                "flex items-center gap-3 px-4 py-3 border-b border-[var(--card-border)] border-s-[3px]",
                moved ? "border-s-red-500" : "border-s-foreground",
            )}
        >
            <BellRing className="w-4 h-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">
                    {t(moved ? "notifications.turnOn.movedTitle" : "notifications.turnOn.title")}
                </p>
                <p className="text-xs text-muted-foreground">
                    {moved
                        ? t("notifications.turnOn.movedBody", { host: window.location.host })
                        : t("notifications.turnOn.body")}
                </p>
            </div>
            {!moved && (
                <button
                    type="button"
                    onClick={later}
                    className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                    {t("notifications.turnOn.later")}
                </button>
            )}
            <button
                type="button"
                onClick={push.toggle}
                disabled={push.busy}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-foreground px-3 py-1 text-xs font-semibold text-[var(--card-bg)] disabled:opacity-60"
            >
                {push.busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {t("notifications.turnOn.button")}
            </button>
        </div>
    );
}
