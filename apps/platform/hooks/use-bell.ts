// apps/platform/hooks/use-bell.ts
//
// What the bell holds, whichever shape it takes: a popover on the computer
// (components/layout/notifications-dropdown.tsx), a tall sheet on the phone
// (components/mobile/notifications/phone-bell.tsx).

import { useState } from "react";
import { isBellChip, type BellChip } from "@/components/layout/bell-chips";
import { useAuth } from "@/hooks/use-auth";
import { useNotificationAttention, useNotificationFacets } from "@/hooks/use-notification-center";
import { useNotificationFeed } from "@/hooks/use-notification-feed";
import { useTitleBadge } from "@/hooks/use-title-badge";
import { diag } from "@/lib/diag";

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

interface BellOptions {
    onOpenChange?: (open: boolean) => void;
    /** The tab title and the sound are global: only one bell on a page may own them. */
    ownsTitleBadge?: boolean;
}

export function useBell({ onOpenChange, ownsTitleBadge = false }: BellOptions = {}) {
    const { user } = useAuth();
    const userId = user?.id;
    // Open state is held here, not left to Radix, because the feed freezes while
    // the list is on screen.
    const [open, setOpen] = useState(false);
    // The button the reader picked, remembered per person (read again when the person changes).
    const [chipState, setChipState] = useState(() => ({ userId, chip: readChip(userId) }));
    if (chipState.userId !== userId) setChipState({ userId, chip: readChip(userId) });
    const chip = chipState.chip;
    const [unreadOnly, setUnreadOnly] = useState(false);
    /** Only this person's lines (their name as stored); the phone picks one here, the computer in its history. */
    const [actor, setActor] = useState<string | null>(null);

    const feed = useNotificationFeed({ filter: chip, unreadOnly, actor }, { live: !open, sound: ownsTitleBadge });
    const facets = useNotificationFacets(null, open).data;
    const attention = useNotificationAttention(open);
    useTitleBadge(ownsTitleBadge ? feed.unreadCount : 0);

    return {
        open,
        setOpen: (next: boolean) => {
            setOpen(next);
            // Opening shows what's true now; after that the list holds still.
            if (next) feed.refresh();
            onOpenChange?.(next);
        },
        chip,
        setChip: (next: BellChip) => {
            setChipState({ userId, chip: next });
            if (!userId) return;
            try {
                localStorage.setItem(chipStorageKey(userId), next);
            } catch (err) {
                diag.warn("[notifications] localStorage unwritable — the bell forgets its button", err);
            }
        },
        unreadOnly,
        setUnreadOnly,
        actor,
        setActor,
        feed,
        facets,
        attention,
    };
}

export type Bell = ReturnType<typeof useBell>;
