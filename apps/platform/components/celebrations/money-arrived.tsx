"use client";

import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import type { MoneyHill } from "@/lib/goals/money-hill";
import { cn } from "@/lib/utils";
import { MoneyFace } from "./money-face";
import { PaperStrips } from "./paper-strips";

/** A courier's payment file is in: what it brought, counted up in the window that read it. */
export function MoneyArrived({ amount, orders, hill }: { amount: number; orders: number; hill: MoneyHill | null }) {
    return (
        <div
            data-testid="money-arrived"
            className={cn("relative w-full max-w-[960px] shrink-0 overflow-hidden rounded-[28px] text-white", balooArabic.variable, balooDigits.variable)}
            style={{ background: HILL_TONES.night.sky }}
        >
            <PaperStrips />
            <MoneyFace amount={amount} orders={orders} hill={hill} wide />
        </div>
    );
}
