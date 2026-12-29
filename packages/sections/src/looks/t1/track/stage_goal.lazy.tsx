"use client";

// Loaded only where a piece hangs in the goal on its own page.
import dynamic from "next/dynamic";

export const StageGoal = dynamic(() => import("./stage_goal.client").then((m) => m.StageGoal));
