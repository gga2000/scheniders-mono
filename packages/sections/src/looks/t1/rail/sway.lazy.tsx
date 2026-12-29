"use client";

// Loaded only where photos hang from the rail.
import dynamic from "next/dynamic";

export const Sway = dynamic(() => import("./sway.client").then((m) => m.Sway));
