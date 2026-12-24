"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { LazyPart } from "@/components/layout/lazy-part";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { useBriefHours } from "./use-brief-hours";

const loadDayBrief = () => import("./day-brief").then((m) => m.DayBrief);

/**
 * The card on the first open of the day, on every page. Its code waits for a
 * signed-in member (never Fermi's support looking in), for 5 AM, and for the
 * page's own first list.
 */
export function DayBriefHost() {
    const { user, tenantId, role, supportView } = useAuth();
    const held = useSideReadsHeld();
    const started = useBriefHours();
    if (!user || !tenantId || !role || supportView) return null;
    return <LazyPart load={loadDayBrief} when={started && !held} props={{ userId: user.id, tenantId, role }} silent />;
}
