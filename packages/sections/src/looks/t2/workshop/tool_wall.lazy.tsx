"use client";

// The browser code of the tool wall, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const ToolWall = dynamic(() => import("./tool_wall.client").then((m) => m.ToolWall));
