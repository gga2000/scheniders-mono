"use client";

// Loaded only on a page that shows the rail (see hero_stories.lazy).
import dynamic from "next/dynamic";

export const ClothesRailClient = dynamic(() => import("./clothes_rail.client").then((m) => m.ClothesRailClient));
