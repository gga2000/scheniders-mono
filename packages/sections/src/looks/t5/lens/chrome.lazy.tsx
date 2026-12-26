"use client";

import dynamic from "next/dynamic";

export const LensHeader = dynamic(() => import("./chrome.client").then((m) => m.LensHeader));
export const LensFooter = dynamic(() => import("./chrome.client").then((m) => m.LensFooter));
