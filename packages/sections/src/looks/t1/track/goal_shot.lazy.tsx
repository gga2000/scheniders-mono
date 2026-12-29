"use client";

// The goal's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const GoalShotClient = dynamic(() => import("./goal_shot.client").then((m) => m.GoalShotClient));
