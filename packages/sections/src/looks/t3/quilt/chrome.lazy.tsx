"use client";

import dynamic from "next/dynamic";

export const QuiltHeader = dynamic(() => import("./chrome.client").then((m) => m.QuiltHeader));
export const QuiltFooter = dynamic(() => import("./chrome.client").then((m) => m.QuiltFooter));
