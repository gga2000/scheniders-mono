import { create } from "zustand";
import type { PlanFeature } from "@scheniders/shared/plan-features";

/**
 * The one upgrade panel of the app (components/plans/upgrade-panel.tsx): a
 * locked tool, or a limit the shop reached, opens it from anywhere with
 * `show(feature)`; it is mounted once in the root layout.
 */
interface UpgradeState {
    feature: PlanFeature | null;
    show: (feature: PlanFeature) => void;
    hide: () => void;
}

export const useUpgradeStore = create<UpgradeState>()((set) => ({
    feature: null,
    show: (feature) => set({ feature }),
    hide: () => set({ feature: null }),
}));
