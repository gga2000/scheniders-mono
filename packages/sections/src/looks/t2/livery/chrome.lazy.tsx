"use client";

// Livery's header and footer, downloaded only by a store that wears the look.
import dynamic from "next/dynamic";

export const LiveryHeader = dynamic(() => import("./chrome.client").then((m) => m.LiveryHeader));
export const LiveryFooter = dynamic(() => import("./chrome.client").then((m) => m.LiveryFooter));
