"use client";

import dynamic from "next/dynamic";

export const RihlaHeader = dynamic(() => import("./chrome.client").then((m) => m.RihlaHeader));
export const RihlaFooter = dynamic(() => import("./chrome.client").then((m) => m.RihlaFooter));
