"use client";

import { create } from "zustand";

interface DayBriefStore {
    /** The card is on screen. */
    open: boolean;
    /** Someone pressed the sun on Home and the numbers are on their way. */
    asked: boolean;
    ask: () => void;
    show: () => void;
    close: () => void;
}

export const useDayBriefStore = create<DayBriefStore>((set) => ({
    open: false,
    asked: false,
    ask: () => set({ asked: true }),
    show: () => set({ open: true, asked: false }),
    close: () => set({ open: false, asked: false }),
}));

/** True while the morning card is on screen: anything else that wants the merchant's eye waits. */
export const useDayBriefOpen = (): boolean => useDayBriefStore((s) => s.open);
