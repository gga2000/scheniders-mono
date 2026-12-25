"use client";

// Enamel's header and footer, downloaded only by a store that wears the look.
import dynamic from "next/dynamic";

export const EnamelHeader = dynamic(() => import("./chrome.client").then((m) => m.EnamelHeader));
export const EnamelFooter = dynamic(() => import("./chrome.client").then((m) => m.EnamelFooter));
