import type { ReactNode } from "react";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { cn } from "@/lib/utils";

const RIDGE = "M0,74 C18,74 22,58 44,58 S74,82 100,70";
const look = HILL_TONES.red;

/**
 * The hill chart's red sky and dark hill with nothing measured on them: the
 * ground for a moment worth stopping at (the look Ali loves, 24 Dec). A curve
 * that shows numbers is HillChart (@scheniders/ui/hill-chart).
 */
export function HillStage({ className, children }: { className?: string; children: ReactNode }) {
    return (
        <div className={cn("relative isolate overflow-hidden text-white", className)} style={{ background: look.sky }}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 -z-10 h-full w-full" aria-hidden="true">
                <path d={`${RIDGE} L100,100 0,100Z`} fill={look.hill} />
                <path d={RIDGE} fill="none" stroke={look.line} strokeWidth="4" vectorEffect="non-scaling-stroke" />
            </svg>
            {children}
        </div>
    );
}
