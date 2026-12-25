"use client";

import dynamic from "next/dynamic";

export const ShashaHeader = dynamic(() => import("./chrome.client").then((m) => m.ShashaHeader));
export const ShashaFooter = dynamic(() => import("./chrome.client").then((m) => m.ShashaFooter));
