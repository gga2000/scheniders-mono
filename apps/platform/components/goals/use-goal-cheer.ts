"use client";

import { useEffect, useState, type RefObject } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { isPageInFront } from "@/components/celebrations/use-quiet-moment";
import type { ShopDay } from "@/lib/goals/shop-day";
import { nextWin, readSeenWins, rememberWin } from "@/lib/goals/wins";

const inView = (box: DOMRect): boolean => box.top >= 0 && box.bottom <= window.innerHeight;

/**
 * True from the moment the day's goal is reached in front of the merchant: the
 * band on Home celebrates it where it happened. Anywhere else, or with a window
 * over Home, it is left for the card in the corner (celebrations.tsx).
 */
export function useGoalCheer(band: RefObject<HTMLElement | null>, day: ShopDay): boolean {
    const { tenantId } = useAuth();
    const [cheered, setCheered] = useState<string | null>(null);
    const mark = `${day.day}:${day.goal}`;
    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            if (!tenantId || !band.current || !isPageInFront() || !inView(band.current.getBoundingClientRect())) return;
            const win = nextWin(day, readSeenWins(tenantId));
            if (win?.kind !== "goal") return;
            rememberWin(tenantId, win, Date.now());
            setCheered(mark);
        });
        return () => cancelAnimationFrame(frame);
    }, [band, day, tenantId, mark]);
    return cheered === mark;
}
