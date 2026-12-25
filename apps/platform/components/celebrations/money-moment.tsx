"use client";

import { HILL_TONES } from "@scheniders/ui/hill-chart";
import type { MoneyWin } from "./money-win-store";
import { MoneyFace } from "./money-face";
import { WinCard } from "./win-card";

/** The shop said a courier's payment is in its hands. */
export function MoneyMoment({ win, onClose }: { win: MoneyWin; onClose: () => void }) {
    return (
        <WinCard colour={HILL_TONES.night.sky} ground={win.hill ? HILL_TONES.night.hill : undefined} onClose={onClose} className="w-[440px]">
            <MoneyFace amount={win.amount} orders={win.orders} hill={win.hill} />
        </WinCard>
    );
}
