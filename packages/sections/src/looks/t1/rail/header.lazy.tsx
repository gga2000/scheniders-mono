"use client";

// Loaded only by a store that wears this look (see hero_stories.lazy).
import dynamic from "next/dynamic";

export const RailHeader = dynamic(() => import("./header.client").then((m) => m.RailHeader));
