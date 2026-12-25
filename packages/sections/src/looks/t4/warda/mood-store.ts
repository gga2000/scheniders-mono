"use client";

import { create } from "zustand";

export type Mood = "light" | "accent" | "dark";

interface MoodState {
  /** The ground of the bouquet on stage; null = no stage on this page. */
  mood: Mood | null;
  set: (mood: Mood | null) => void;
}

/** The wire between the bouquets and the header, which wears their ground. */
export const useMood = create<MoodState>()((set) => ({ mood: null, set: (mood) => set({ mood }) }));
