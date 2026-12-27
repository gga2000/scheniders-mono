"use client";

import dynamic from "next/dynamic";

export const LaktaHeader = dynamic(() => import("./chrome.client").then((m) => m.LaktaHeader));
export const LaktaFooter = dynamic(() => import("./chrome.client").then((m) => m.LaktaFooter));
