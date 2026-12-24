"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { LazyPart } from "@/components/layout/lazy-part";
import { useViewport } from "@/hooks/use-viewport";
import { useSideReadsHeld } from "@/lib/first-load-hold";

const loadGoalMini = () => import("./goal-mini").then((m) => m.GoalMini);
const NO_PROPS = {};

/** The small goal in the top bar. Like the celebrations, it waits for the page's own first list. */
export function GoalMiniHost() {
    const { tenantId, role } = useAuth();
    const { isMobile } = useViewport();
    const held = useSideReadsHeld();
    return <LazyPart load={loadGoalMini} when={!!tenantId && !!role && !held && !isMobile} props={NO_PROPS} silent />;
}
