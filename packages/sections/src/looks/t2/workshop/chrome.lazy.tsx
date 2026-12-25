"use client";

// Workshop's header and footer, downloaded only by a store that wears the look.
import dynamic from "next/dynamic";

export const WorkshopHeader = dynamic(() => import("./chrome.client").then((m) => m.WorkshopHeader));
export const WorkshopFooter = dynamic(() => import("./chrome.client").then((m) => m.WorkshopFooter));
