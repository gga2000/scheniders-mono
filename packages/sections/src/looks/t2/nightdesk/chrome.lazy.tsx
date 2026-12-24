"use client";

// Night desk's header and footer, downloaded only by a store that wears the look.
import dynamic from "next/dynamic";

export const NightHeader = dynamic(() => import("./chrome.client").then((m) => m.NightHeader));
export const NightFooter = dynamic(() => import("./chrome.client").then((m) => m.NightFooter));
