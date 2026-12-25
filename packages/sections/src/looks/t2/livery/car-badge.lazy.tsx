"use client";

// The card's «يركب على سيارتك», kept out of every page without one.
import dynamic from "next/dynamic";

export const FitsMyCar = dynamic(() => import("./car-badge.client").then((m) => m.FitsMyCar));
