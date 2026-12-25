"use client";

// Loaded only by a store that wears this look (see hero_stories.lazy).
import dynamic from "next/dynamic";

export const TrackHeader = dynamic(() => import("./header.client").then((m) => m.TrackHeader));
