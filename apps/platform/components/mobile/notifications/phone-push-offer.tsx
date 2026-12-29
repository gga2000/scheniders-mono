"use client";

import { BellRing, Loader2, X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { NotificationPushState } from "@/hooks/use-notification-push";
import { usePushOffer } from "@/hooks/use-push-offer";

/** The bell's offer to let orders reach this phone while Fermi is closed; the X puts it off. */
export function PhonePushOffer({ push }: { push?: NotificationPushState }) {
    const { t } = useLanguage();
    const offer = usePushOffer(push);
    if (!push || !offer) return null;
    const { moved, later } = offer;

    return (
        <div data-testid="phone-push-offer" className="mb-2 flex min-h-[60px] items-center gap-3 rounded-[26px] bg-(--card-bg) p-2 pe-1.5">
            <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[18px] bg-foreground/[0.06] text-foreground">
                <BellRing className="h-[22px] w-[22px]" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-snug text-foreground">{t(moved ? "notifications.turnOn.movedTitle" : "phone.bell.turnOn.title")}</span>
                {moved && <span className="block text-[13.5px] leading-snug text-(--foreground-muted)">{t("notifications.turnOn.movedBody", { host: window.location.host })}</span>}
            </span>
            <button
                type="button"
                onClick={push.toggle}
                disabled={push.busy}
                className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-foreground px-4 text-[15px] font-bold text-background active:scale-[0.97] disabled:opacity-60"
            >
                {push.busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {t("notifications.turnOn.button")}
            </button>
            {!moved && (
                <button type="button" onClick={later} aria-label={t("notifications.turnOn.later")} className="-ms-1.5 grid h-11 w-9 shrink-0 place-items-center text-(--foreground-muted)">
                    <X className="h-5 w-5" aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
