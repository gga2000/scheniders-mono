"use client";

import dynamic from "next/dynamic";

export const GhatsaHeader = dynamic(() => import("./chrome.client").then((m) => m.GhatsaHeader));
export const GhatsaFooter = dynamic(() => import("./chrome.client").then((m) => m.GhatsaFooter));
