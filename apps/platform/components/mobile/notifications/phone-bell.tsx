"use client";

import { Bell, Loader2 } from "lucide-react";
import { useState } from "react";
import { LazyPart } from "@/components/layout/lazy-part";
import { useBell } from "@/hooks/use-bell";
import { useLanguage } from "@/hooks/use-language";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";

// The bell and its number are on every page; what it opens downloads once the page is quiet, or on the first tap.
const loadSheet = () => import("./phone-bell-sheet").then((m) => m.PhoneBellSheet);
const loadSettings = () => import("./phone-notification-settings").then((m) => m.PhoneNotificationSettings);

/** The phone's bell: how many lines wait, and the sheet that holds them. */
export function PhoneBell() {
    const { t } = useLanguage();
    const bell = useBell({ ownsTitleBadge: true });
    const [settingsOpen, setSettingsOpen] = useState(false);
    const { unreadCount } = bell.feed;
    useWarmWhenQuiet(loadSheet);

    return (
        <div className="relative">
            <button
                type="button"
                onClick={() => bell.setOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={bell.open}
                aria-label={unreadCount > 0 ? t("phone.bell.waiting", { count: unreadCount }) : t("phone.bell.title")}
                data-testid="phone-bell-button"
                className="relative grid h-11 w-11 place-items-center rounded-full bg-(--card-bg) text-foreground active:scale-95"
            >
                <Bell className="h-[22px] w-[22px]" aria-hidden="true" />
                {unreadCount > 0 && (
                    <span className="absolute -end-1 -top-1 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-[#d91f36] px-1.5 text-[12px] font-bold leading-none tabular-nums text-white">
                        {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                )}
            </button>
            <LazyPart
                load={loadSheet}
                when={bell.open}
                props={{ bell, onSettings: () => setSettingsOpen(true) }}
                onFail={() => bell.setOpen(false)}
                fallback={
                    <span aria-busy="true" className="absolute inset-0 grid place-items-center rounded-full bg-(--card-bg)">
                        <Loader2 className="h-5 w-5 animate-spin text-(--foreground-muted)" aria-hidden="true" />
                    </span>
                }
            />
            <LazyPart load={loadSettings} when={settingsOpen} props={{ open: settingsOpen, onOpenChange: setSettingsOpen }} onFail={() => setSettingsOpen(false)} />
        </div>
    );
}
