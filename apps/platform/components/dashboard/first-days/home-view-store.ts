"use client";

import { create } from "zustand";

/** «كل الأرقام»: a new shop's owner asked for the usual Home. Kept while the app stays open, so coming back to Home does not undo it. */
export const useHomeView = create<{ allNumbers: boolean; setAllNumbers: (all: boolean) => void }>((set) => ({
    allNumbers: false,
    setAllNumbers: (allNumbers) => set({ allNumbers }),
}));
