"use client";

// =====================================================================
// kids-age-store — the child's age, chosen once per visit
// =====================================================================
// The age picker writes it, the age grid filters by it, and the product
// sheet and page suggest a size from it. Kept in session storage, so it
// follows the shopper from the home page to a product and back, and is
// forgotten when the visit ends. Starts with no age (everything shows)
// on the server and the first client render; `useKidsAgeHydrated` loads
// the stored one after mount, so the markup always matches.
// =====================================================================

import { useEffect } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { KIDS_AGE_LIMIT } from "@scheniders/shared";

interface KidsAgeState {
  /** Whole years, or null before the shopper chose one. */
  age: number | null;
  setAge: (age: number | null) => void;
}

const storage = createJSONStorage<Pick<KidsAgeState, "age">>(() => {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined") {
    return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
  }
  return window.sessionStorage;
});

export const useKidsAge = create<KidsAgeState>()(
  persist(
    (set) => ({
      age: null,
      setAge: (age) =>
        set({ age: age === null ? null : Math.min(KIDS_AGE_LIMIT, Math.max(0, Math.round(age))) }),
    }),
    {
      name: "scheniders-kids-age",
      storage,
      partialize: (s) => ({ age: s.age }),
      skipHydration: true,
    },
  ),
);

/** Load the visit's stored age once the page is on screen. */
export function useKidsAgeHydrated(): void {
  useEffect(() => {
    if (!useKidsAge.persist.hasHydrated()) void useKidsAge.persist.rehydrate();
  }, []);
}
