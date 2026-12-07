"use client";

import { useState } from "react";
import { BellRing, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/components/providers/language-provider";
import type { NotificationPushState } from "@/hooks/use-notification-push";
import { cn } from "@/lib/utils";

/** «مو هسه» hides the line this long. */
const LATER_MS = 14 * 24 * 60 * 60 * 1000;
const laterKey = (userId: string) => `pushTurnOnLater:${userId}`;

function hiddenUntil(userId: string): number {
    if (typeof window === "undefined") return 0;
    return Number(window.localStorage.getItem(laterKey(userId)) ?? 0);
}

/**
 * The top line of the bell for someone whose computer gets no pop-ups yet
 * (push round 2, 7 Dec 2026: 1 of 18 teammates had them). One click asks the
 * browser. Someone still signed up on the old address is told so instead, with
 * no «مو هسه»: until they turn on here, every pop-up shows the old address.
 */
export function PushTurnOnLine({ push }: { push: NotificationPushState }) {
    const { user } = useAuth();
    const { t } = useLanguage();
    const [later, setLater] = useState(() => (user?.id ? hiddenUntil(user.id) : 0));

    if (!user?.id || !push.ready || push.availability !== "ready" || push.enabled) return null;
    const moved = push.onOldAddress;
    if (!moved && later > Date.now()) return null;

    const hide = () => {
        const until = Date.now() + LATER_MS;
        window.localStorage.setItem(laterKey(user.id), String(until));
        setLater(until);
    };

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
                    onClick={hide}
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
