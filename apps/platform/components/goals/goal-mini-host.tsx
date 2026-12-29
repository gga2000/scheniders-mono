"use client";

import { LazyPart } from "@/components/layout/lazy-part";
import { useGoalsReady } from "./use-goals-ready";

const loadGoalMini = () => import("./goal-mini").then((m) => m.GoalMini);
const NO_PROPS = {};

/** The small goal in the top bar, and the window that opens the whole of it. */
export function GoalMiniHost() {
    return <LazyPart load={loadGoalMini} when={useGoalsReady()} props={NO_PROPS} silent />;
}
