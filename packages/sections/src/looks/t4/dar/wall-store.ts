"use client";

import { create } from "zustand";

export type Wall = "light" | "dark";

interface WallState {
  /** The wall the page's top is standing in front of; null = past the rooms. */
  wall: Wall | null;
  set: (wall: Wall | null) => void;
}

/** The wire between the rooms and the header, which writes straight on the
 *  wall while the shopper is in the house and gets a ground after it. */
export const useWall = create<WallState>()((set) => ({ wall: "light", set: (wall) => set({ wall }) }));
