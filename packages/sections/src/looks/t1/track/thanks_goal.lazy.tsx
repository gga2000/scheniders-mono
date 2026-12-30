"use client";

// Loaded only on the thank-you page.
import dynamic from "next/dynamic";

export const ThanksGoal = dynamic(() => import("./thanks_goal.client").then((m) => m.ThanksGoal));
