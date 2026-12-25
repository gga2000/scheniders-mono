"use client";

import { create } from "zustand";
import { GOAL_ASK_CLOSED_KEY as KEY } from "@/lib/goals/shop-day";


interface GoalUi {
    dialogOpen: boolean;
    setDialogOpen: (open: boolean) => void;
    recordsOpen: boolean;
    setRecordsOpen: (open: boolean) => void;
    /** Shops whose «شكد هدفك باليوم؟» was closed on this device. */
    askClosed: ReadonlySet<string>;
    closeAsk: (tenantId: string) => void;
}

function readClosed(): ReadonlySet<string> {
    try {
        return new Set((window.localStorage.getItem(KEY) ?? "").split(",").filter(Boolean));
    } catch {
        // Storage blocked: the question can be closed for this visit only.
        return new Set();
    }
}

/** What Home remembers about asking for a goal: the band, its window and the header button share it. */
export const useGoalUi = create<GoalUi>((set, get) => ({
    dialogOpen: false,
    setDialogOpen: (dialogOpen) => set({ dialogOpen }),
    recordsOpen: false,
    setRecordsOpen: (recordsOpen) => set({ recordsOpen }),
    askClosed: typeof window === "undefined" ? new Set() : readClosed(),
    closeAsk: (tenantId) => {
        const askClosed = new Set([...get().askClosed, tenantId]);
        set({ askClosed });
        try {
            window.localStorage.setItem(KEY, [...askClosed].join(","));
        } catch {
            // Same: this visit remembers it.
        }
    },
}));
