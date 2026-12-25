"use client";

// Loaded only by a store that wears this look (see hero_stories.lazy).
import dynamic from "next/dynamic";

export const TrackFooter = dynamic(() => import("./footer.client").then((m) => m.TrackFooter));
