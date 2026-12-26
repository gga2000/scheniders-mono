"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import type { NotificationPushState } from "@/hooks/use-notification-push";

/** «مو هسه» hides the offer this long. */
const LATER_MS = 14 * 24 * 60 * 60 * 1000;
const laterKey = (userId: string) => `pushTurnOnLater:${userId}`;

const isPutOff = (userId: string) => Number(window.localStorage.getItem(laterKey(userId)) ?? 0) > Date.now();

export interface PushOffer {
    /** Signed up on the old address: until they turn on here, every pop-up shows that one, so there is no «مو هسه». */
    moved: boolean;
    later: () => void;
}

/** The bell's offer to turn pop-ups on for someone whose device gets none yet (push round 2, 7 Dec 2026: 1 of 18 teammates had them); null when there is nothing to offer. */
export function usePushOffer(push: NotificationPushState | undefined): PushOffer | null {
    const { user } = useAuth();
    const [putOff, setPutOff] = useState(() => (user?.id ? isPutOff(user.id) : false));

    if (!user?.id || !push?.ready || push.availability !== "ready" || push.enabled) return null;
    const moved = push.onOldAddress;
    if (!moved && putOff) return null;
    return {
        moved,
        later: () => {
            window.localStorage.setItem(laterKey(user.id), String(Date.now() + LATER_MS));
            setPutOff(true);
        },
    };
}
