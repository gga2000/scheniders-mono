"use client";

import { useState } from "react";
import { Popover, PopoverTrigger, PopoverContent } from "@scheniders/ui/popover";
import { Bell, Loader2 } from "lucide-react";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import { LazyPart } from "./lazy-part";
import { useLanguage } from "@/components/providers/language-provider";
import { useBell } from "@/hooks/use-bell";

// The bell and its number are on every page; what it opens downloads once the page is quiet, or on the first tap.
const loadPanel = () => import("./notifications-panel").then((m) => m.NotificationsPanel);
const loadDrawer = () => import("./notification-drawer").then((m) => m.NotificationDrawer);
const loadSettingsDialog = () => import("./notification-settings-dialog").then((m) => m.NotificationSettingsDialog);

interface NotificationsDropdownProps {
    onOpenChange?: (open: boolean) => void;
    /** The tab title is global: only one bell on a page may own it, or the two fight over the prefix. */
    ownsTitleBadge?: boolean;
}

/** The computer's bell; the phone's is components/mobile/notifications/phone-bell.tsx. */
export function NotificationsDropdown({ onOpenChange, ownsTitleBadge = false }: NotificationsDropdownProps) {
    const bell = useBell({ onOpenChange, ownsTitleBadge });
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const { t } = useLanguage();
    const { unreadCount } = bell.feed;
    useWarmWhenQuiet(loadPanel);

    const close = () => bell.setOpen(false);
    const openDrawer = () => {
        close();
        setDrawerOpen(true);
    };

    return (
        <>
        <Popover open={bell.open} onOpenChange={bell.setOpen}>
            <PopoverTrigger asChild>
                <button
                    className="relative w-10 h-10 rounded-full bg-[var(--card-bg)] border border-[var(--card-border)] flex items-center justify-center text-muted hover:text-foreground hover:border-[var(--foreground-muted)] transition-all data-[state=open]:ring-2 data-[state=open]:ring-[var(--pastel-yellow)] data-[state=open]:border-transparent"
                    title={t("notifications.title")}
                >
                    <Bell className="w-5 h-5" />
                    {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center shadow-lg">
                            {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                    )}
                </button>
            </PopoverTrigger>

            <PopoverContent
                align="end"
                className="w-[480px] overflow-hidden rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-0 shadow-xl"
                style={{ zIndex: "var(--z-header-overlay)" }}
            >
                <LazyPart
                    load={loadPanel}
                    when
                    props={{ bell, onSettings: () => setSettingsOpen(true), onHistory: openDrawer, onClose: close }}
                    onFail={close}
                    fallback={
                        <div aria-busy="true" className="flex h-64 items-center justify-center">
                            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                        </div>
                    }
                />
            </PopoverContent>

            <LazyPart
                load={loadSettingsDialog}
                when={settingsOpen}
                props={{ open: settingsOpen, onOpenChange: setSettingsOpen }}
                onFail={() => setSettingsOpen(false)}
            />
        </Popover>
        <LazyPart
            load={loadDrawer}
            when={drawerOpen}
            props={{ open: drawerOpen, onOpenChange: setDrawerOpen, initialKind: bell.chip }}
            onFail={() => setDrawerOpen(false)}
        />
        </>
    );
}
