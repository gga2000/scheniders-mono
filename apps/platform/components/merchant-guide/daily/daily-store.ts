"use client";

import { create } from "zustand";
import type { DailyStep, DailyView } from "@/lib/merchant-guide/daily";

/**
 * What the daily steps remember for this visit. The guide unmounts while
 * the Orders page reads its first list (useSideReadsHeld), so none of it
 * can live in the component.
 */
interface DailyVisit {
    /** The shop all of this is about; another shop starts clean. */
    tenantId: string | null;
    /** Steps seen still open in this visit: one of them turning done is worth a moment. */
    seenOpen: ReadonlySet<DailyStep>;
    /** A step that was just finished, waiting for its moment. */
    finished: DailyStep | null;
    /** The day's card was closed on this Baghdad day (kept on the device too, daily.ts). */
    askedDay: string | null;
    /** The day's card opened by hand, from «دليلك» or right after a finished step. */
    opened: boolean;
    /** Where the steps stand, for pages that show the day's step themselves; null outside a trial. */
    view: DailyView | null;
}

interface DailyVisitStore extends DailyVisit {
    start: (tenantId: string, askedDay: string | null) => void;
    /** Takes the steps as they stand now, and holds on to one that was open before. */
    look: (steps: readonly { id: DailyStep; done: boolean }[]) => void;
    setAskedDay: (day: string) => void;
    setOpened: (opened: boolean) => void;
    clearFinished: () => void;
    setView: (view: DailyView | null) => void;
    /** Home in a shop's first days shows the step on the page: its card then opens only when asked for. */
    onHome: boolean;
    setOnHome: (onHome: boolean) => void;
}

const CLEAN: DailyVisit = { tenantId: null, seenOpen: new Set(), finished: null, askedDay: null, opened: false, view: null };

export const useDailyVisit = create<DailyVisitStore>((set) => ({
    ...CLEAN,
    start: (tenantId, askedDay) => set((s) => (s.tenantId === tenantId ? s : { ...CLEAN, tenantId, askedDay })),
    look: (steps) =>
        set((s) => {
            const open = steps.filter((step) => !step.done).map((step) => step.id);
            // Several at once (two tabs, a phone): the last one in the week's order speaks for them.
            const closed = steps.filter((step) => step.done && s.seenOpen.has(step.id)).at(-1);
            const same = open.length === s.seenOpen.size && open.every((id) => s.seenOpen.has(id));
            if (same && !closed) return s;
            return { seenOpen: new Set(open), finished: closed?.id ?? s.finished };
        }),
    setAskedDay: (askedDay) => set({ askedDay }),
    setOpened: (opened) => set({ opened }),
    clearFinished: () => set({ finished: null }),
    setView: (view) => set({ view }),
    onHome: false,
    setOnHome: (onHome) => set({ onHome }),
}));
