"use client";

import { cn } from "@/lib/utils";

/** The meter's ten steps: five products each on Start's 50. */
const STEPS = 10;

const FILL: Record<"yellow" | "pink" | "ink", { on: string; off: string }> = {
    yellow: { on: "bg-amber-600", off: "bg-white/80 dark:bg-white/10" },
    pink: { on: "bg-rose-600", off: "bg-white/80 dark:bg-white/10" },
    ink: { on: "bg-(--nav-accent)", off: "bg-white/15" },
};

/**
 * The products used against the Start cap as ten steps, like a battery
 * (Ali, 2026-12-11, look A): amber on the soft yellow card, rose on the pink
 * one at the cap, the accent on the ink panel.
 */
export function ProductCapMeter({
    used,
    limit,
    tone,
    className,
}: {
    used: number;
    limit: number;
    tone: "yellow" | "pink" | "ink";
    className?: string;
}) {
    const share = limit > 0 ? Math.min(1, used / limit) : 1;
    const lit = Math.round(share * STEPS);
    const fill = FILL[tone];
    return (
        <div
            className={cn("grid grid-cols-10 gap-1", className)}
            role="meter"
            aria-valuemin={0}
            aria-valuemax={limit}
            aria-valuenow={Math.min(used, limit)}
            data-testid="product-cap-meter"
        >
            {Array.from({ length: STEPS }, (_, i) => (
                <span key={i} className={cn("h-2 rounded-full", i < lit ? fill.on : fill.off)} />
            ))}
        </div>
    );
}
