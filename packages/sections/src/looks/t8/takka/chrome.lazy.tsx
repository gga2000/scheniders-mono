"use client";

import dynamic from "next/dynamic";

export const TakkaHeader = dynamic(() => import("./chrome.client").then((m) => m.TakkaHeader));
export const TakkaFooter = dynamic(() => import("./chrome.client").then((m) => m.TakkaFooter));
