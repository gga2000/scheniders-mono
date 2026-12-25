"use client";

// jewel_tray's browser code, loaded only on a page that shows it (see
// hero_stories.lazy).
import dynamic from "next/dynamic";

export const JewelTrayClient = dynamic(() => import("./jewel_tray.client").then((m) => m.JewelTrayClient));
