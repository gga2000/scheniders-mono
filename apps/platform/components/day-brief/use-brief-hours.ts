"use client";

import { useClock } from "@/hooks/use-quiet-moment";
import { baghdadHour } from "@/lib/analytics/dashboard-calculations";
import { BRIEF_FROM_HOUR } from "@/lib/day-brief/brief";

const dayStarted = (): boolean => baghdadHour(new Date()) >= BRIEF_FROM_HOUR;

/** The brief's day has started (5 AM in Baghdad). */
export function useBriefHours(): boolean {
    return useClock(dayStarted);
}
