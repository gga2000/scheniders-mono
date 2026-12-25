"use client";

// size_lanes's browser code, loaded only on a page that shows it (see
// hero_stories.lazy).
import dynamic from "next/dynamic";

export const SizeLanesClient = dynamic(() => import("./size_lanes.client").then((m) => m.SizeLanesClient));
