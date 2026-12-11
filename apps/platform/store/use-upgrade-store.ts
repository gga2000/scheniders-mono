import { create } from "zustand";
import type { PlanFeature } from "@scheniders/shared/plan-features";
import type { ShieldBand } from "@/lib/shield/trust";

/**
 * What the merchant was looking at when Shield's report was locked: the
 * customer's score and colour, which every plan sees. The panel shows them
 * on top, like the report would, with the reasons locked under them.
 */
export interface ShieldUpgradeContext {
    score: number;
    band: ShieldBand;
    isNew: boolean;
}

/**
 * The one upgrade panel of the app (components/plans/upgrade-panel.tsx): a
 * locked tool, or a limit the shop reached, opens it from anywhere with
 * `show(feature)`; it is mounted once in the root layout.
 */
interface UpgradeState {
    feature: PlanFeature | null;
    shield: ShieldUpgradeContext | null;
    show: (feature: PlanFeature, shield?: ShieldUpgradeContext) => void;
    hide: () => void;
}

export const useUpgradeStore = create<UpgradeState>()((set) => ({
    feature: null,
    shield: null,
    show: (feature, shield) => set({ feature, shield: shield ?? null }),
    hide: () => set({ feature: null, shield: null }),
}));
