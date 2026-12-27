"use client";

import dynamic from "next/dynamic";

export const FoamHeader = dynamic(() => import("./chrome.client").then((m) => m.FoamHeader));
export const FoamFooter = dynamic(() => import("./chrome.client").then((m) => m.FoamFooter));
