"use client";

import { useState } from "react";
import { useNotificationFeed } from "@/hooks/use-notification-feed";
import { Popover, PopoverTrigger, PopoverContent } from "@scheniders/ui/popover";
import { Bell, Loader2 } from "lucide-react";
import { useTitleBadge } from "@/hooks/use-title-badge";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import { LazyPart } from "./lazy-part";
import { isBellChip, type BellChip } from "./bell-chips";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/providers/language-provider";
import { useAuth } from "@/hooks/use-auth";
import { useNotificationAttention, useNotificationFacets } from "@/hooks/use-notification-center";
import { diag } from "@/lib/diag";

// The bell and its number are on every page; what it opens downloads once the page is quiet, or on the first tap.
const loadPanel = () => import("./notifications-panel").then((m) => m.NotificationsPanel);
const loadDrawer = () => import("./notification-drawer").then((m) => m.NotificationDrawer);
const loadSettingsDialog = () => import("./notification-settings-dialog").then((m) => m.NotificationSettingsDialog);

const chipStorageKey = (userId: string) => `notifChip:${userId}`;

/** The button this person left the bell on, on this device. */
function readChip(userId: string | undefined): BellChip {
    if (!userId) return "all";
    try {
        const saved = localStorage.getItem(chipStorageKey(userId));
        return isBellChip(saved) ? saved : "all";
    } catch (err) {
        diag.warn("[notifications] localStorage unreadable — the bell opens on «الكل»", err);
        return "all";
    }
}

interface NotificationsDropdownProps {
    onOpenChange?: (open: boolean) => void;
    /**
     * The tab title is global, but this component mounts twice (desktop + mobile
     * bars, both present even when one is CSS-hidden). Only one instance may own
     * it, or the two fight over the prefix.
     */
    ownsTitleBadge?: boolean;
}

export function NotificationsDropdown({ onOpenChange, ownsTitleBadge = false }: NotificationsDropdownProps) {
    const { user } = useAuth();
    const userId = user?.id;
    // Open state is held here, not left to Radix, because the feed freezes while
    // the panel is on screen.
    const [open, setOpen] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    // The button the reader picked, remembered per person (read again when the person changes).
    const [chipState, setChipState] = useState(() => ({ userId, chip: readChip(userId) }));
    if (chipState.userId !== userId) setChipState({ userId, chip: readChip(userId) });
    const chip = chipState.chip;
    const setChip = (next: BellChip) => {
        setChipState({ userId, chip: next });
        if (!userId) return;
        try {
            localStorage.setItem(chipStorageKey(userId), next);
        } catch (err) {
            diag.warn("[notifications] localStorage unwritable — the bell forgets its button", err);
        }
    };
    const [unreadOnly, setUnreadOnly] = useState(false);
    const feed = useNotificationFeed({ filter: chip, unreadOnly }, { live: !open, sound: ownsTitleBadge });
    const { unreadCount, refresh } = feed;
    const facets = useNotificationFacets(null, open);
    const attention = useNotificationAttention(open);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const { t } = useLanguage();

    useTitleBadge(ownsTitleBadge ? unreadCount : 0);
    useWarmWhenQuiet(loadPanel);

    const close = () => {
        setOpen(false);
        onOpenChange?.(false);
    };
    const openDrawer = () => {
        close();
        setDrawerOpen(true);
    };

    return (
        <>
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                // Opening shows what's true now; after that the list holds still.
                if (next) refresh();
                onOpenChange?.(next);
            }}
        >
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
                className={cn(
                    "p-0 overflow-hidden bg-[var(--card-bg)] border-[var(--card-border)] shadow-xl",
                    // A desktop popover; on a phone the feed gets the screen's width and
                    // everything under the bell. Not `fixed`: the popover's wrapper is moved
                    // with a transform, so "fixed" is measured from it and the panel was 2px high.
                    "max-sm:h-(--radix-popover-content-available-height) max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:rounded-t-2xl",
                    "sm:w-[480px] sm:rounded-2xl",
                )}
                style={{ zIndex: "var(--z-header-overlay)" }}
            >
                <LazyPart
                    load={loadPanel}
                    when
                    props={{
                        feed, attention, facets: facets.data, chip, setChip, unreadOnly, setUnreadOnly,
                        onSettings: () => setSettingsOpen(true),
                        onHistory: openDrawer,
                        onClose: close,
                    }}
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
            props={{ open: drawerOpen, onOpenChange: setDrawerOpen, initialKind: chip }}
            onFail={() => setDrawerOpen(false)}
        />
        </>
    );
}
