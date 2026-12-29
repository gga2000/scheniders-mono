"use client";

// The browser code of scene_hero's desk, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const DeskLight = dynamic(() => import("./desk_light.client").then((m) => m.DeskLight));
