"use client";

import dynamic from "next/dynamic";

export const DeechHeader = dynamic(() => import("./chrome.client").then((m) => m.DeechHeader));
export const DeechFooter = dynamic(() => import("./chrome.client").then((m) => m.DeechFooter));
