// How strong the shopper likes their tea. The opening sets it, the tea tray
// further down brews by it.

import { create } from "zustand";

export const STRENGTHS = ["light", "medium", "strong"] as const;
export type Strength = (typeof STRENGTHS)[number];

/** 0 is the lightest tea, 100 the strongest. */
export const strengthAt = (value: number): Strength => (value < 34 ? "light" : value < 67 ? "medium" : "strong");

export const useTea = create<{ value: number; pour: (value: number) => void }>((set) => ({
  value: 50,
  pour: (value) => set({ value }),
}));
