"use client";

import dynamic from "next/dynamic";

export const KashtaHeader = dynamic(() => import("./chrome.client").then((m) => m.KashtaHeader));
export const KashtaFooter = dynamic(() => import("./chrome.client").then((m) => m.KashtaFooter));
