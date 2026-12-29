"use client";

import { LazyPart } from "@/components/layout/lazy-part";
import { useGoalsReady } from "./use-goals-ready";

const loadOrdersGoal = () => import("./orders-goal").then((m) => m.OrdersGoal);

/** The goal on the Orders page: in its title row, or in the slim bar the toolbar folds into. */
export function OrdersGoalHost({ folded = false }: { folded?: boolean }) {
    return <LazyPart load={loadOrdersGoal} when={useGoalsReady()} props={{ folded }} silent />;
}
