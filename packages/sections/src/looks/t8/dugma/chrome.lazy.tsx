"use client";

import dynamic from "next/dynamic";

export const DugmaHeader = dynamic(() => import("./chrome.client").then((m) => m.DugmaHeader));
export const DugmaFooter = dynamic(() => import("./chrome.client").then((m) => m.DugmaFooter));
