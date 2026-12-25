"use client";

import { create } from "zustand";
import type { MoneyHill } from "@/lib/goals/money-hill";

export interface MoneyWin {
    kind: "money";
    amount: number;
    orders: number;
    hill: MoneyHill | null;
}

interface MoneyWinStore {
    /** Waiting to be shown: the merchant just said it arrived. */
    waiting: MoneyWin | null;
    arrived: (win: Omit<MoneyWin, "kind">) => void;
    clear: () => void;
}

/** From the button that says the money is here to the card that celebrates it. */
export const useMoneyWin = create<MoneyWinStore>((set) => ({
    waiting: null,
    arrived: (win) => set({ waiting: { kind: "money", ...win } }),
    clear: () => set({ waiting: null }),
}));
