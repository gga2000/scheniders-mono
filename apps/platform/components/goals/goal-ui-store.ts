"use client";

import { create } from "zustand";
import { GOAL_ASK_CLOSED_KEY, GOAL_SPAN_KEY, type GoalSpan } from "@/lib/goals/goal-top";
import type { StoryFactId } from "@/lib/goals/story-facts";

export interface GoalOpener {
    small: HTMLElement;
    align: "end" | "center";
}

interface GoalUi {
    /** The goal being chosen in its window; null while the window is closed. */
    choosing: GoalSpan | null;
    choose: (span: GoalSpan | null) => void;
    /** Which goal Home shows on this device; null until someone picks one. */
    span: GoalSpan | null;
    showSpan: (span: GoalSpan) => void;
    recordsOpen: boolean;
    setRecordsOpen: (open: boolean) => void;
    /** The number whose story picture is being made; null while its window is closed. */
    story: StoryFactId | null;
    tellStory: (story: StoryFactId | null) => void;
    /** Shops whose «شكد هدفك باليوم؟» was closed on this device. */
    askClosed: ReadonlySet<string>;
    closeAsk: (tenantId: string) => void;
    /** The places a page keeps for the goal, and whether it is in sight there. Two for a moment, while a toolbar folds. */
    pagePills: ReadonlyMap<HTMLElement, boolean>;
    markPagePill: (place: HTMLElement, inSight: boolean) => void;
    dropPagePill: (place: HTMLElement) => void;
    /** What the whole goal was opened from, and which of its sides the two share; null while it is closed. */
    openedFrom: GoalOpener | null;
    openFrom: (from: GoalOpener | null) => void;
}

function read(key: string): string {
    if (typeof window === "undefined") return "";
    try {
        return window.localStorage.getItem(key) ?? "";
    } catch {
        // Storage blocked: what is picked holds for this visit only.
        return "";
    }
}

function keep(key: string, value: string): void {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // Same: this visit remembers it.
    }
}

const isSpan = (value: string): value is GoalSpan => value === "day" || value === "month";
const kept = read(GOAL_SPAN_KEY);

/** What the app remembers about goals and wins: their bands, windows and cards share it. */
export const useGoalUi = create<GoalUi>((set, get) => ({
    choosing: null,
    choose: (choosing) => set({ choosing }),
    span: isSpan(kept) ? kept : null,
    showSpan: (span) => {
        set({ span });
        keep(GOAL_SPAN_KEY, span);
    },
    recordsOpen: false,
    setRecordsOpen: (recordsOpen) => set({ recordsOpen }),
    story: null,
    tellStory: (story) => set({ story }),
    askClosed: new Set(read(GOAL_ASK_CLOSED_KEY).split(",").filter(Boolean)),
    closeAsk: (tenantId) => {
        const askClosed = new Set([...get().askClosed, tenantId]);
        // It may have been opened from its small look: that window goes with it.
        set({ askClosed, openedFrom: null });
        keep(GOAL_ASK_CLOSED_KEY, [...askClosed].join(","));
    },
    pagePills: new Map(),
    markPagePill: (place, inSight) => set({ pagePills: new Map(get().pagePills).set(place, inSight) }),
    dropPagePill: (place) => set({ pagePills: new Map([...get().pagePills].filter(([kept]) => kept !== place)) }),
    openedFrom: null,
    openFrom: (openedFrom) => set({ openedFrom }),
}));

/** The page has a place of its own for the goal, and it is out of sight there. */
export const goalScrolledAway = ({ pagePills }: Pick<GoalUi, "pagePills">): boolean => pagePills.size > 0 && ![...pagePills.values()].some(Boolean);
