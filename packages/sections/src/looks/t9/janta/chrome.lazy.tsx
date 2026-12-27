"use client";

import dynamic from "next/dynamic";

export const JantaHeader = dynamic(() => import("./chrome.client").then((m) => m.JantaHeader));
export const JantaFooter = dynamic(() => import("./chrome.client").then((m) => m.JantaFooter));
