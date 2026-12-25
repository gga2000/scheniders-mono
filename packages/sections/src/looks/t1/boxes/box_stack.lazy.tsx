"use client";

// Loaded only on a page that shows the stack (see hero_stories.lazy).
import dynamic from "next/dynamic";

export const StackKeeper = dynamic(() => import("./box_stack.client").then((m) => m.StackKeeper));
