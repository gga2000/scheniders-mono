"use client";

import { useState } from "react";
import { GoalBar } from "@/components/grow/goal-bar";
import { usePayingGoal } from "@/hooks/use-paying-goal";

/**
 * The thin goal line on the Dashboard (build plan idea 22): paying shops
 * against the target and day Ali set on Grow. Nothing shows while there is
 * no goal, when Settings hides it, or when the read fails (the Dashboard's
 * own numbers stay the page's answer).
 */
export function DashboardGoalLine() {
  const read = usePayingGoal();
  const [nowMs] = useState(() => Date.now());
  const answer = read.data;
  if (!answer?.goal || answer.goal.hidden) return null;
  return <GoalBar goal={answer.goal} payingNow={answer.paying_now} paying4wAgo={answer.paying_4w_ago} nowMs={nowMs} thin />;
}
